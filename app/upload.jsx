import Image from "next/image";
import { useLocale } from "./locale.jsx";
import React, { useState, useRef } from "react";
import { ErrorText, Icon, Photo } from "./ui.jsx";

async function preparePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw new Error("This file could not be opened. Try another photo.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.68, 0.5]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length < 1400000) return data;
  }
  throw new Error("This image is too detailed. Try a smaller crop.");
}

export function Upload({
  record,
  privatePhoto,
  image,
  setImage,
  processing,
  setProcessing,
}) {
  const { t } = useLocale();

  const field = useRef(null);
  const [error, setError] = useState("");
  const existing =
    image === undefined && (record.image_key || record.photo != null);
  const hasPhoto = existing || image;
  async function choose(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    setError("");
    setProcessing(true);
    try {
      setImage(await preparePhoto(file));
    } catch (error) {
      setError(error.message);
    } finally {
      setProcessing(false);
    }
  }
  return (
    <div className="upload">
      <strong>
        {t("Item photo")} <span>{t("(optional)")}</span>
      </strong>
      <div className="upload-row">
        {existing ? (
          <Photo item={record} />
        ) : image ? (
          <Image
            unoptimized
            loading="eager"
            width={76}
            height={60}
            className="photo"
            src={image}
            alt={t("Selected photo preview")}
          />
        ) : (
          <Icon name="camera" size={26} />
        )}
        <input
          ref={field}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={choose}
          aria-label={t("Item photo")}
        />
        <button
          type="button"
          onClick={() => field.current.click()}
          disabled={processing}
          aria-describedby="photo-hint"
        >
          {processing
            ? t("Preparing…")
            : hasPhoto
              ? t("Replace photo")
              : t("Choose photo")}
        </button>
        {hasPhoto && (
          <button
            type="button"
            className="text"
            disabled={processing}
            onClick={() => {
              setImage(null);
              setError("");
            }}
          >
            {t("Remove")}
          </button>
        )}
        <span role="status">
          {image ? t("Photo ready") : t("JPG, PNG or WebP · Up to 10 MB")}
        </span>
      </div>
      <p id="photo-hint">
        {privatePhoto
          ? t("Only you can see this photo.")
          : t(
              "Visible in the inventory. Keep ID numbers and private markings out of the photo.",
            )}
      </p>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
