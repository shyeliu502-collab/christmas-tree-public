const MAX_PHOTOS = 8;
const slots = [
  [50, 23], [35, 35], [65, 39], [28, 52],
  [50, 53], [72, 57], [38, 68], [61, 70]
];

const $ = (selector) => document.querySelector(selector);
const state = { photos: [], selected: null, message: "愿你被温柔相待" };
const editor = $("#editor");

function b64Encode(bytes) {
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64Decode(value) {
  value = value.replace(/-/g, "+").replace(/_/g, "/");
  value += "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const size = 320;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const scale = Math.max(size / bitmap.width, size / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.68);
}

async function loadHashData() {
  if (!location.hash.startsWith("#data=")) return;
  try {
    const json = new TextDecoder().decode(b64Decode(location.hash.slice(6)));
    const payload = JSON.parse(json);
    state.photos = Array.isArray(payload.photos) ? payload.photos.slice(0, MAX_PHOTOS) : [];
    state.message = payload.message || state.message;
  } catch {
    toast("分享链接中的照片无法读取");
  }
}

function renderLights() {
  const positions = [
    [50,15],[36,28],[64,29],[30,43],[51,42],[69,48],
    [25,58],[44,57],[58,61],[76,64],[35,72],[54,73],[67,77]
  ];
  $("#treeLights").innerHTML = positions.map(([x,y], i) =>
    `<i class="tree-light" style="left:${x}%;top:${y}%;animation-delay:${i * -.15}s"></i>`
  ).join("");
}

function render() {
  $("#greetingSubtext").textContent = state.message;
  $("#messageInput").value = state.message;

  const ornaments = $("#photoOrnaments");
  ornaments.innerHTML = slots.map(([x,y], i) => {
    const photo = state.photos[i];
    return photo
      ? `<button class="ornament" data-index="${i}" style="left:${x}%;top:${y}%" aria-label="照片 ${i + 1}">
           <img src="${photo}" alt="" />
         </button>`
      : `<button class="ornament empty" data-index="${i}" style="left:${x}%;top:${y}%" aria-label="添加照片">＋</button>`;
  }).join("");

  const strip = $("#photoStrip");
  strip.innerHTML = state.photos.map((photo, i) => `
    <button class="photo-thumb ${state.selected === i ? "selected" : ""}" data-index="${i}">
      <img src="${photo}" alt="照片 ${i + 1}" />
      <span class="remove" data-remove="${i}" role="button" aria-label="删除照片">×</span>
    </button>
  `).join("");

  $("#addPhoto").hidden = state.photos.length >= MAX_PHOTOS;
  $("#addPhoto").style.display = state.photos.length >= MAX_PHOTOS ? "none" : "block";
  $("#addPhoto").innerHTML = state.selected !== null
    ? "<span>↻</span>更换照片"
    : "<span>＋</span>添加照片";
}

function openEditor(index) {
  if (index !== undefined) state.selected = index;
  editor.classList.add("open");
  editor.setAttribute("aria-hidden", "false");
}

function closeEditor() {
  editor.classList.remove("open");
  editor.setAttribute("aria-hidden", "true");
}

let toastTimer;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

async function handleFiles(files) {
  const replaceIndex = state.selected;
  if (replaceIndex !== null && replaceIndex < state.photos.length) {
    const file = Array.from(files)[0];
    if (!file || !file.type.startsWith("image/")) return;
    try {
      state.photos[replaceIndex] = await compressImage(file);
      render();
      toast("照片已更换");
    } catch {
      toast("这张照片暂时无法读取");
    }
    return;
  }

  const remaining = MAX_PHOTOS - state.photos.length;
  const chosen = Array.from(files).slice(0, remaining);
  if (!chosen.length) {
    toast(`最多只能添加 ${MAX_PHOTOS} 张照片`);
    return;
  }
  for (const file of chosen) {
    if (!file.type.startsWith("image/")) continue;
    try {
      state.photos.push(await compressImage(file));
    } catch {
      toast("这张照片暂时无法读取");
    }
  }
  state.selected = state.photos.length ? state.photos.length - 1 : null;
  render();
  toast("照片已装饰到圣诵树");
}

async function makeShareLink() {
  if (!state.photos.length) {
    openEditor();
    toast("先添加照片吧");
    return null;
  }
  const payload = JSON.stringify({ photos: state.photos, message: state.message });
  const bytes = new TextEncoder().encode(payload);
  const data = b64Encode(bytes);
  if (data.length > 70000) {
    toast("照片太多，请减少照片后再分享");
    return null;
  }
  const url = new URL(location.href);
  url.hash = `data=${data}`;
  return url.toString();
}

async function share() {
  const url = await makeShareLink();
  if (!url) return;
  if (navigator.share) {
    try {
      await navigator.share({ title: "我的照片圣诵树", text: state.message, url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("分享链接已复制");
  } catch {
    prompt("复制这个链接分享给朋友：", url);
  }
}

$("#addPhoto").addEventListener("click", () => $("#fileInput").click());
$("#editButton").addEventListener("click", () => openEditor());
$("#closeEditor").addEventListener("click", closeEditor);
$("#shareButton").addEventListener("click", share);
$("#fileInput").addEventListener("change", (event) => handleFiles(event.target.files));
$("#messageInput").addEventListener("input", (event) => {
  state.message = event.target.value.trim() || " ";
  $("#greetingSubtext").textContent = state.message;
});

$("#photoStrip").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove]");
  if (remove) {
    state.photos.splice(Number(remove.dataset.remove), 1);
    state.selected = null;
    render();
    return;
  }
  const thumb = event.target.closest("[data-index]");
  if (thumb) {
    state.selected = Number(thumb.dataset.index);
    render();
  }
});

$("#photoOrnaments").addEventListener("click", (event) => {
  const ornament = event.target.closest("[data-index]");
  if (ornament) openEditor(Number(ornament.dataset.index));
});

(async () => {
  await loadHashData();
  renderLights();
  render();
  if (location.hash.startsWith("#data=")) {
    $("#editButton").title = "查看模式";
  } else if (!state.photos.length) {
    setTimeout(() => openEditor(), 450);
  }
})();
