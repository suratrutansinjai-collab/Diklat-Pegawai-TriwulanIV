// =========================================================================
// KONFIGURASI GOOGLE APPS SCRIPT WEB APP URL
// Ganti nilai di bawah ini dengan URL Web App hasil Deploy Google Apps Script
// =========================================================================
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzEXfVlyaiwMNWoweuELXU5ShS-P0y9KTJF8vEygHQkt5iEmR5HdQJ1Td0gSSTZNq39xQ/exec";

const form = document.getElementById("diklatForm");
const fileInput = document.getElementById("sertifikat");
const fileLabel = document.getElementById("fileLabel");
const statusBox = document.getElementById("statusBox");
const submitBtn = document.getElementById("submitBtn");
const resetBtn = document.getElementById("resetBtn");
const uploadProgress = document.getElementById("uploadProgress");
const progressText = document.getElementById("progressText");
const progressBar = document.getElementById("progressBar");
const successModal = document.getElementById("successModal");
const modalSummary = document.getElementById("modalSummary");
const closeModalBtn = document.getElementById("closeModalBtn");

const DEFAULT_FILE_LABEL =
  "<strong>Pilih file sertifikat</strong> atau seret ke sini<span>Format: PDF, JPG, atau PNG (maks. 5 MB · gambar otomatis dikompres agar cepat)</span>";

let lastSubmittedSignature = "";
let preparedFileCache = null;

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text || "");
  return div.innerHTML;
}

function setProgress(percent, message) {
  uploadProgress.classList.remove("hidden");
  progressBar.style.width = percent + "%";
  progressText.textContent = message;
}

function hideProgress() {
  uploadProgress.classList.add("hidden");
  progressBar.style.width = "0%";
}

function showStatus(type, message) {
  statusBox.className = "status-box " + type;
  statusBox.textContent = message;
}

function showSuccessAlertModal(data) {
  modalSummary.innerHTML =
    "<div><strong>Nama:</strong> " + escapeHtml(data.nama) + "</div>" +
    "<div><strong>NIP:</strong> <span class='mono'>" + escapeHtml(data.nip) + "</span></div>" +
    "<div><strong>Diklat:</strong> " + escapeHtml(data.diklat) + "</div>" +
    "<div><strong>File:</strong> " + escapeHtml(data.fileName) + "</div>";
  successModal.classList.remove("hidden");
  closeModalBtn.focus();
}

closeModalBtn.addEventListener("click", () => {
  successModal.classList.add("hidden");
});

// Kompres gambar JPG/PNG otomatis agar upload jauh lebih cepat
function compressImageIfNeeded(file) {
  return new Promise((resolve, reject) => {
    const isImage = file.type === "image/jpeg" || file.type === "image/png";
    if (!isImage || file.size <= 200 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const base64 = result.includes(",") ? result.split(",")[1] : result;
        resolve({
          fileName: file.name,
          mimeType: file.type || "application/pdf",
          fileBase64: base64,
          finalSize: file.size,
        });
      };
      reader.onerror = () => reject(new Error("Gagal membaca file sertifikat."));
      reader.readAsDataURL(file);
      return;
    }

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1500;
      let width = img.width;
      let height = img.height;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      const base64 = compressedDataUrl.split(",")[1];
      const estimatedBytes = Math.round((base64.length * 3) / 4);

      if (estimatedBytes < file.size) {
        const newName = file.name.replace(/\.(png|jpg|jpeg)$/i, ".jpg");
        resolve({
          fileName: newName,
          mimeType: "image/jpeg",
          fileBase64: base64,
          finalSize: estimatedBytes,
        });
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve({
            fileName: file.name,
            mimeType: file.type,
            fileBase64: res.includes(",") ? res.split(",")[1] : res,
            finalSize: file.size,
          });
        };
        reader.readAsDataURL(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal memproses gambar sertifikat."));
    };
    img.src = objectUrl;
  });
}

// Pra-proses file langsung saat dipilih agar saat klik Kirim jauh lebih cepat
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  preparedFileCache = null;

  if (!file) {
    fileLabel.innerHTML = DEFAULT_FILE_LABEL;
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showStatus("error", "Ukuran file sertifikat maksimal 5 MB.");
    fileInput.value = "";
    fileLabel.innerHTML = DEFAULT_FILE_LABEL;
    return;
  }

  fileLabel.innerHTML =
    "<strong>" + escapeHtml(file.name) + "</strong><span>Menyiapkan file...</span>";

  try {
    preparedFileCache = await compressImageIfNeeded(file);
    const sizeKB = (preparedFileCache.finalSize / 1024).toFixed(1);
    fileLabel.innerHTML =
      "<strong>" +
      escapeHtml(preparedFileCache.fileName) +
      "</strong><span>Ukuran siap kirim: " +
      sizeKB +
      " KB · Siap diunggah</span>";
  } catch (err) {
    showStatus("error", err.message);
  }
});

function isUrlConfigured() {
  return (
    APPS_SCRIPT_URL &&
    APPS_SCRIPT_URL.startsWith("https://script.google.com/") &&
    !APPS_SCRIPT_URL.includes("GANTI_DENGAN_URL")
  );
}

// Kirim data ke Google Spreadsheet melalui Apps Script
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!isUrlConfigured()) {
    showStatus(
      "error",
      "URL Google Apps Script belum diisi pada script.js. Silakan deploy Code.gs terlebih dahulu."
    );
    return;
  }

  const nama = document.getElementById("nama").value.trim();
  const nip = document.getElementById("nip").value.trim();
  const golongan = document.getElementById("golongan").value.trim();
  const jabatan = document.getElementById("jabatan").value.trim();
  const diklat = document.getElementById("diklat").value.trim();
  const file = fileInput.files[0];

  if (!nama || !nip || !golongan || !jabatan || !diklat || !file) {
    showStatus("error", "Harap lengkapi seluruh kolom wajib dan pilih file sertifikat.");
    return;
  }

  const currentSignature = [nip, diklat, file.name].join("|");
  if (lastSubmittedSignature === currentSignature) {
    showStatus(
      "error",
      "Data dengan NIP, diklat, dan file yang sama baru saja berhasil Anda kirim. Ubah data jika ingin menginput kegiatan lain."
    );
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Mengirim Data...";
  statusBox.className = "status-box hidden";

  try {
    setProgress(35, "Mempersiapkan file sertifikat...");
    const prepared = preparedFileCache || (await compressImageIfNeeded(file));

    setProgress(70, "Mengirim data & mengunggah file ke Google Spreadsheet...");

    const payload = {
      nama: nama,
      nip: nip,
      golongan: golongan,
      jabatan: jabatan,
      diklat: diklat,
      fileName: prepared.fileName,
      mimeType: prepared.mimeType,
      fileBase64: prepared.fileBase64,
    };

    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (result.status === "success") {
      setProgress(100, "Selesai disimpan.");
      lastSubmittedSignature = currentSignature;
      preparedFileCache = null;

      form.reset();
      fileLabel.innerHTML = DEFAULT_FILE_LABEL;
      hideProgress();

      // Tampilkan Alert Modal yang jelas agar pengguna aware & tidak input 2 kali
      showSuccessAlertModal({
        nama: nama,
        nip: nip,
        diklat: diklat,
        fileName: prepared.fileName,
      });

      // Fallback alert native opsional saat dibuka sebagai file lokal
      try {
        if (window.top === window.self) {
          window.alert(
            "BERHASIL! Data atas nama " +
              nama +
              " (NIP " +
              nip +
              ") dan File Sertifikat telah tersimpan ke Google Spreadsheet."
          );
        }
      } catch (e) {}
    } else {
      throw new Error(result.message || "Gagal menyimpan data ke Google Spreadsheet.");
    }
  } catch (err) {
    hideProgress();
    showStatus("error", "Terjadi kesalahan: " + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Kirim & Simpan Data";
  }
});

resetBtn.addEventListener("click", () => {
  statusBox.className = "status-box hidden";
  hideProgress();
  preparedFileCache = null;
  fileLabel.innerHTML = DEFAULT_FILE_LABEL;
});
