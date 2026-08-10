# 🌿 CropShield — Leaf Disease Detection Training Pipeline

Production-ready image classification training pipeline built on **EfficientNet-B0** and the **PlantDoc** dataset. After training, the pipeline outputs a `.pth` model checkpoint and a `classes.json` mapping that can be loaded directly by the FastAPI inference server.

---

## Table of Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Dataset Setup](#dataset-setup)
- [Training](#training)
- [Expected Outputs](#expected-outputs)
- [Project Structure](#project-structure)
- [Configuration](#configuration)

---

## Requirements

| Component  | Version   |
|------------|-----------|
| Python     | ≥ 3.11    |
| PyTorch    | 2.3.1     |
| Torchvision| 0.18.1    |
| CUDA       | 11.8 / 12.x (optional, but recommended) |

---

## Installation

### 1. Navigate to the python-server directory

```bash
cd python-server
```

### 2. Create a virtual environment

```bash
python3 -m venv myenv
```

### 3. Activate the virtual environment

```bash
# Linux / macOS
source myenv/bin/activate

# Windows (PowerShell)
myenv\Scripts\Activate.ps1
```

### 4. Install all dependencies

```bash
pip install -r requirements.txt
```

> **GPU note:** The `torch==2.3.1` package listed in `requirements.txt` installs the CUDA-capable build by default if a compatible NVIDIA GPU is present. If you want a specific CUDA version, install PyTorch manually first:
> ```bash
> # CUDA 11.8
> pip install torch==2.3.1+cu118 torchvision==0.18.1+cu118 --index-url https://download.pytorch.org/whl/cu118
> # Then install remaining packages
> pip install -r requirements.txt
> ```

---

## Dataset Setup

This project uses the **PlantDoc** dataset.

1. Download the dataset from the official source or Kaggle.
2. Extract it so that each disease class is a sub-directory:

```
python-server/
└── data/
    └── PlantDoc/
        ├── train/
        │   ├── Apple___Scab/
        │   │   ├── img001.jpg
        │   │   └── …
        │   ├── Tomato___Early_Blight/
        │   │   └── …
        │   └── … (one folder per disease class)
        └── test/
            ├── Apple___Scab/
            └── …
```

> The number of classes is detected **automatically** from the folder names — no hard-coding required.

---

## Training

From inside `python-server/` (with the virtual environment activated):

```bash
python training/train.py
```

### What happens during training

1. **Device Detection** — Automatically uses CUDA GPU if available, falls back to CPU.
2. **Dataset Loading** — Loads PlantDoc from `data/PlantDoc/` using `ImageFolder`.
3. **Statistics** — Prints total samples, class count, and all class names.
4. **Model Init** — Loads EfficientNet-B0 with ImageNet pretrained weights, replaces the classifier head.
5. **Training Loop** — 25 epochs with:
   - `CrossEntropyLoss`
   - `AdamW` optimizer (LR = `1e-4`, weight_decay = `1e-4`)
   - `tqdm` progress bars per epoch
6. **Checkpointing** — On every validation accuracy improvement, saves:
   - `models/best_model.pth`
   - `app/classes.json`
7. **Summary** — Prints best accuracy and total training time.

### Example console output

```
══════════════════════════════════════════════════════════
  🌿 CropShield — Leaf Disease Detection Training
══════════════════════════════════════════════════════════
2026-08-07 15:00:01 | INFO     | Training on GPU: NVIDIA GeForce RTX 3080 (10.0 GB)

────────────────────────────────────────────────────────
  DATASET STATISTICS
────────────────────────────────────────────────────────
  Train samples      :  2,569
  Validation samples :    638
  Number of classes  :     27
────────────────────────────────────────────────────────

  CLASS NAMES:
    [  0]  Apple___Apple_scab
    [  1]  Apple___Black_rot
    …

────────────────────────────────────────────────────────
  TRAINING PROGRESS
────────────────────────────────────────────────────────
  Epoch  1/25  |  Train Loss: 2.8431  |  Val Loss: 2.3102  |  Val Acc: 0.3521 (35.21%) ✅ BEST
  Epoch  2/25  |  Train Loss: 2.1204  |  Val Loss: 1.9823  |  Val Acc: 0.4312 (43.12%) ✅ BEST
  …
  Epoch 25/25  |  Train Loss: 0.4211  |  Val Loss: 0.8203  |  Val Acc: 0.8740 (87.40%)

══════════════════════════════════════════════════════════
  TRAINING COMPLETE
────────────────────────────────────────────────────────
  Best Val Accuracy : 87.40%
  Training Time     : 1h 23m 45s
  Best Model saved  : models/best_model.pth
  Class Map saved   : app/classes.json
══════════════════════════════════════════════════════════
```

---

## Expected Outputs

After training completes:

| File | Description |
|------|-------------|
| `models/best_model.pth` | Best model checkpoint (weights + metadata + class names) |
| `app/classes.json` | Index-to-class-name mapping for inference |

### `app/classes.json` format

```json
{
  "0": "Apple___Apple_scab",
  "1": "Apple___Black_rot",
  "2": "Apple___Cedar_apple_rust",
  "3": "Apple___healthy",
  ...
}
```

### `models/best_model.pth` contents

The checkpoint stores the following keys:

| Key | Description |
|-----|-------------|
| `model_state_dict` | EfficientNet-B0 weights |
| `optimizer_state_dict` | AdamW optimizer state |
| `epoch` | Epoch at which this checkpoint was saved |
| `accuracy` | Best validation accuracy |
| `num_classes` | Number of output classes |
| `class_names` | Ordered list of class name strings |

---

## Project Structure

```
python-server/
│
├── training/               # Training pipeline
│   ├── __init__.py
│   ├── train.py            # Main entry point
│   ├── dataset.py          # DataLoader factories + transforms
│   ├── model.py            # EfficientNet-B0 factory
│   └── utils.py            # Seed, accuracy, checkpointing, timing
│
├── app/
│   ├── __init__.py
│   └── classes.json        # Generated after training
│
├── models/
│   └── best_model.pth      # Generated after training
│
├── data/
│   └── PlantDoc/
│       ├── train/          # Place training images here
│       └── test/           # Place validation images here
│
├── main.py                 # FastAPI server (unchanged)
└── requirements.txt        # All dependencies
```

---

## Configuration

Hyper-parameters are defined as constants at the top of `training/train.py`:

| Parameter | Default | Description |
|-----------|---------|-------------|
| `NUM_EPOCHS` | `25` | Number of training epochs |
| `LEARNING_RATE` | `1e-4` | AdamW learning rate |
| `BATCH_SIZE` | `32` | Mini-batch size |
| `SEED` | `42` | Random seed for reproducibility |

To change them, edit the constants at the top of `training/train.py`.

---

## Error Handling

The pipeline handles common failure scenarios gracefully:

| Error | Handled By |
|-------|-----------|
| Dataset directory missing | `FileNotFoundError` with helpful path message |
| Empty class folders | `ValueError` with instructions |
| Corrupted/invalid images | `_safe_loader` logs and skips the file |
| GPU unavailable | Falls back to CPU with a warning |
| Missing class sub-directories | Validation in `_validate_image_folder` |
