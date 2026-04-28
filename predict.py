
import os
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'
import warnings
warnings.filterwarnings("ignore")

import hashlib
import sys
import json
import numpy as np
from PIL import Image
import tensorflow as tf
from tensorflow.keras.applications.efficientnet_v2 import preprocess_input

# 🔥 LOAD YOUR MODEL
model = tf.keras.models.load_model("/home/b49/fabric-samples/test-network/ecg_model_v2.keras")

# ⚠️ IMPORTANT — match training classes
class_names = ["Abnormal Heartbeat Patients", "Myocardial Infarction Patients", "Normal Person", "Patient that have History of Myocardial Infraction"]  # CHANGE based on your dataset folder names



def predict(image_path):
    img = Image.open(image_path).convert("RGB")
    img = np.array(img)

    h, w, _ = img.shape

    top_ratio = 0.185
    bottom_ratio = 0.04
    left_ratio = 0.032
    right_ratio = 0.02

    top = int(top_ratio * h)
    bottom = int((1 - bottom_ratio) * h)
    left = int(left_ratio * w)
    right = int((1 - right_ratio) * w)

    # 🔥 EXACT same as training
    img = img[top:bottom, left:right]

    img = tf.image.resize(img, (224, 224)).numpy()
    img = preprocess_input(img)
    img = np.expand_dims(img, axis=0)

    # preds = model.predict(img)
    preds = model.predict(img, verbose=0)

    # print("RAW:", preds)

    class_index = np.argmax(preds)
    prediction = class_names[class_index]

    return prediction





def hash_image(image_path):
    with open(image_path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


if __name__ == "__main__":
    image_path = sys.argv[1]

    pred = predict(image_path)
    img_hash = hash_image(image_path)

    result = {
        "prediction": pred,
        "imageHash": img_hash
    }

    print(json.dumps(result))