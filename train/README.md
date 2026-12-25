# Our own model

This takes an open model (Qwen3.5, Apache 2.0) and teaches it to use our tools, stick to the facts and answer the way we do. The tuned model is a set of files we keep and run ourselves.

## 1. Make practice conversations

    node --no-warnings train/make_data.mjs 2500

This writes about 10,000 practice turns to `train/data`, in English and Hindi, about made-up clinics and coaching institutes. Our scripted agent is the teacher and it uses the real tools, so every booking, fee and time is true. It doesn't cover Hinglish yet: that should come from real, approved conversations.

## 2. Train

On a computer with an NVIDIA GPU. For the 4B model, plan on 24 GB of GPU memory:

    pip install -r train/requirements.txt
    python train/train.py --base Qwen/Qwen3.5-4B

To check the set-up on any computer, use a small model and add `--steps 4 --batch 1`.

## 3. Test before using it

    node --no-warnings train/test_model.mjs http://127.0.0.1:8081/v1 5

The test uses businesses and services that are not in the training data. It runs with the safety checks off, so you see what the model does alone. Run it on the original model and on the tuned one. Keep the tuned one only if it gets more right and makes no more untrue statements.

## 4. Run it

With vLLM on a GPU:

    vllm serve train/out/model --served-model-name marlowbell --language-model-only --enable-auto-tool-choice --tool-call-parser qwen3_coder

Or with llama.cpp, which also runs without a GPU, slowly:

    python convert_hf_to_gguf.py train/out/model --outfile marlowbell.gguf --outtype f16
    llama-quantize marlowbell.gguf marlowbell-q4.gguf q4_k_m
    llama-server -m marlowbell-q4.gguf --jinja -c 16384 --port 8081

Then set `MODEL_URL` in `agent/.env`.

## What has been checked

On a small computer without a GPU, December 2026:

- **The steps work.** A tiny model (Qwen3.5 0.8B) was trained for four steps, merged, converted and served. Its error on held-out examples fell from 0.753 to 0.588. Four steps don't make a useful model, and 0.8B is too small for this job: it got stuck in loops.
- **Starting score.** The untuned Qwen3.5 4B, with no safety checks, got 11 of 16 right, one try per case. It missed both emergencies (good advice, but staff weren't told), both questions it couldn't answer (staff weren't told), and booked one session on the wrong day.
- **With the safety checks on,** the cases it had missed were fixed. One Hindi counselling booking still fails, because the model keeps asking "shall I book it?".
- **Not done:** a full training run, and a check that the tuned model beats the original. That needs a GPU. vLLM hasn't been run here either.
- **Speed.** Without a GPU, a reply takes 20 to 60 seconds. That's fine for testing, not for customers.
