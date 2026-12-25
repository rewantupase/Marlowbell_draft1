"""Teach an open model our way of working (LoRA fine-tuning).

  python train/train.py --base Qwen/Qwen3.5-4B --out train/out

Needs an NVIDIA GPU for real use. --steps 4 on a small model checks the set-up on any computer.
The result in OUT/model is a complete model: keep it private, serve it with vLLM, or convert it for llama.cpp (see README).
"""
import argparse
import json
from pathlib import Path

import torch
from datasets import Dataset, Features, Json, List, Value
from peft import LoraConfig
from transformers import AutoTokenizer
from trl import SFTConfig, SFTTrainer

p = argparse.ArgumentParser()
p.add_argument("--base", default="Qwen/Qwen3.5-4B")
p.add_argument("--data", default="train/data")
p.add_argument("--out", default="train/out")
p.add_argument("--epochs", type=float, default=2)
p.add_argument("--steps", type=int, default=-1, help="stop early, for a quick check")
p.add_argument("--batch", type=int, default=4)
p.add_argument("--max-length", type=int, default=4096)
a = p.parse_args()
gpu = torch.cuda.is_available()


def load(name, limit=None):
    rows = [json.loads(line) for line in Path(a.data, name).read_text().splitlines()][:limit]
    rows = [{"prompt": r["prompt"], "completion": r["completion"], "tools": json.dumps(r["tools"], ensure_ascii=False)} for r in rows]
    # Json columns keep each tool call exactly as written. Without them every call is padded with empty arguments.
    return Dataset.from_list(rows, features=Features({"prompt": List(Json()), "completion": List(Json()), "tools": Value("string")}))


quick = a.steps > 0
tokenizer = AutoTokenizer.from_pretrained(a.base)
served_template = tokenizer.chat_template  # training uses a marked-up copy; the finished model keeps the original
trainer = SFTTrainer(
    model=a.base,
    processing_class=tokenizer,
    train_dataset=load("train.jsonl", a.steps * a.batch * 2 if quick else None),
    eval_dataset=load("check.jsonl", 4 if quick else None),
    peft_config=LoraConfig(r=32, lora_alpha=32, lora_dropout=0.05, task_type="CAUSAL_LM",
                           target_modules=r"(?!.*visual).*\.(q_proj|k_proj|v_proj|o_proj|in_proj|out_proj|gate_proj|up_proj|down_proj)"),
    args=SFTConfig(
        output_dir=f"{a.out}/steps", num_train_epochs=a.epochs, max_steps=a.steps, learning_rate=2e-4, warmup_steps=0 if quick else 50, lr_scheduler_type="constant" if quick else "cosine",
        per_device_train_batch_size=a.batch, per_device_eval_batch_size=a.batch, gradient_accumulation_steps=1 if quick else 4, activation_checkpointing=True,
        max_length=a.max_length, assistant_only_loss=True,  # learn only what the agent says and does this turn
        model_init_kwargs={"dtype": "bfloat16"}, bf16=True, use_cpu=not gpu,
        eval_strategy="no" if quick else "steps", eval_steps=200, save_steps=200, save_total_limit=2, load_best_model_at_end=not quick, logging_steps=1 if quick else 10, report_to="none", seed=7,
    ),
)

# Look at one example the way the model will: anything not in this text is not being learned.
batch = trainer.data_collator([trainer.train_dataset[0]])
learned = batch["labels"][0]
print("LEARNS FROM:", repr(tokenizer.decode(learned[learned != -100])))
print(f"{int((learned != -100).sum())} of {len(learned)} tokens")

before = trainer.evaluate()["eval_loss"]
trainer.train()
print(f"check loss: {before:.3f} before, {trainer.evaluate()['eval_loss']:.3f} after")

model = trainer.model.merge_and_unload()
model.save_pretrained(f"{a.out}/model")
tokenizer.chat_template = served_template
tokenizer.save_pretrained(f"{a.out}/model")
for f in ("preprocessor_config.json", "video_preprocessor_config.json"):  # some converters look for these
    if Path(a.base, f).exists():
        Path(a.out, "model", f).write_text(Path(a.base, f).read_text())
print("Saved", f"{a.out}/model")
