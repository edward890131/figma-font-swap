// =============================================================
// Font Swap 字型標記替換
// -------------------------------------------------------------
// 用途：雲端 MCP 載不到某些字型（例如 PingFang TC）時，
//       先用替代字型排版，並在文字圖層名稱留下「標記」，
//       之後在本機 Figma 執行這支 plugin，一次換回正確的樣式／字型。
//
// 支援兩種標記（寫在圖層名稱裡，可放在名稱任何位置）：
//   1. ⟦ts:樣式名稱|樣式key⟧   → 套用 Library 文字樣式
//      例：⟦ts:14pt/regular|4f11f1f6da3e34269a6e233370330613829e694d⟧
//   2. ⟦font:字型家族/字重⟧     → 只換字型（沒有 Library 樣式時用）
//      例：⟦font:PingFang TC/Medium⟧
//
// 範圍：有選取圖層 → 只處理選取範圍內；沒選取 → 處理目前整個頁面
// 成功後會把標記從圖層名稱移除；失敗的圖層保留標記，並列在清單上
// =============================================================

// 標記的格式：⟦類型:內容⟧
const TAG_RE = /⟦(ts|font):([^⟧]+)⟧/;

// 快取：同一個樣式 / 字型只匯入、載入一次，加快速度
const styleCache = new Map(); // key → TextStyle 或 Error
const fontCache = new Map();  // "家族/字重" → true 或 Error

// 匯入 Library 文字樣式（有快取）
async function getStyle(key) {
  if (!styleCache.has(key)) {
    try {
      styleCache.set(key, await figma.importStyleByKeyAsync(key));
    } catch (e) {
      styleCache.set(key, new Error("無法匯入樣式（這個檔案可能沒有存取該 Library 的權限）"));
    }
  }
  const s = styleCache.get(key);
  if (s instanceof Error) throw s;
  return s;
}

// 載入字型（有快取）；本機沒有就丟出錯誤
async function loadFont(fontName) {
  const id = fontName.family + "/" + fontName.style;
  if (!fontCache.has(id)) {
    try {
      await figma.loadFontAsync(fontName);
      fontCache.set(id, true);
    } catch (e) {
      fontCache.set(id, new Error("這台電腦沒有字型「" + id + "」"));
    }
  }
  const r = fontCache.get(id);
  if (r instanceof Error) throw r;
}

// 載入圖層「目前」用到的所有字型（Figma 規定改文字前要先載入）
// 目前字型載不到也沒關係，替換時會整段覆蓋，所以這裡失敗不中斷
async function loadCurrentFonts(node) {
  const segs = node.getStyledTextSegments(["fontName"]);
  for (const seg of segs) {
    try { await loadFont(seg.fontName); } catch (e) { /* 忽略 */ }
  }
}

// 把「家族/字重」字串拆成 Figma 的 fontName 物件
function parseFont(text) {
  const i = text.lastIndexOf("/");
  if (i <= 0) throw new Error("font 標記格式錯誤，應為 ⟦font:家族/字重⟧");
  return { family: text.slice(0, i).trim(), style: text.slice(i + 1).trim() };
}

// 移除圖層名稱中的標記，並清掉多餘空白
function stripTag(name) {
  return name.replace(TAG_RE, "").replace(/\s{2,}/g, " ").trim() || "Text";
}

// 處理單一文字圖層
async function processNode(node) {
  const m = node.name.match(TAG_RE);
  const type = m[1];
  const value = m[2];

  await loadCurrentFonts(node);

  if (type === "ts") {
    // ⟦ts:名稱|key⟧ → key 在最後一個「|」之後
    const key = value.slice(value.lastIndexOf("|") + 1).trim();
    if (!key) throw new Error("ts 標記缺少樣式 key");
    const style = await getStyle(key);
    await loadFont(style.fontName); // 確認本機有這個字型
    await node.setTextStyleIdAsync(style.id);
  } else {
    // ⟦font:家族/字重⟧ → 整段文字換成指定字型
    const fontName = parseFont(value);
    await loadFont(fontName);
    node.fontName = fontName;
  }

  node.name = stripTag(node.name);
}

// 找出範圍內所有帶標記的文字圖層
function collectTargets() {
  const roots = figma.currentPage.selection.length
    ? figma.currentPage.selection
    : [figma.currentPage];
  const found = [];
  for (const root of roots) {
    if (root.type === "TEXT" && TAG_RE.test(root.name)) found.push(root);
    if ("findAllWithCriteria" in root) {
      for (const n of root.findAllWithCriteria({ types: ["TEXT"] })) {
        if (TAG_RE.test(n.name)) found.push(n);
      }
    }
  }
  // 選取範圍可能互相包含，用 id 去除重複
  const seen = new Set();
  return found.filter(n => !seen.has(n.id) && seen.add(n.id));
}

// 失敗清單的簡易介面（可點擊選取該圖層）
function showFailures(failures, okCount) {
  const rows = failures.map(f =>
    `<li><a href="#" data-id="${f.id}">${escapeHtml(f.name)}</a><br><small>${escapeHtml(f.reason)}</small></li>`
  ).join("");
  figma.showUI(`
    <style>
      body{font:12px/1.5 -apple-system,sans-serif;margin:12px;color:#333}
      h3{margin:0 0 8px;font-size:13px} ul{padding-left:16px;margin:0}
      li{margin-bottom:8px} a{color:#0d6efd;text-decoration:none} small{color:#888}
    </style>
    <h3>成功 ${okCount} 個，失敗 ${failures.length} 個</h3>
    <p style="margin:0 0 8px;color:#888">點圖層名稱可選取並捲動到該圖層</p>
    <ul>${rows}</ul>
    <script>
      document.querySelectorAll("a").forEach(a => a.onclick = e => {
        e.preventDefault();
        parent.postMessage({ pluginMessage: { select: a.dataset.id } }, "*");
      });
    </script>`, { width: 360, height: 420 });

  figma.ui.onmessage = async msg => {
    if (!msg.select) return;
    const n = await figma.getNodeByIdAsync(msg.select);
    if (n) {
      figma.currentPage.selection = [n];
      figma.viewport.scrollAndZoomIntoView([n]);
    }
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

// ===== 主流程 =====
async function main() {
  const targets = collectTargets();
  if (!targets.length) {
    figma.closePlugin("找不到帶有 ⟦ts:…⟧ 或 ⟦font:…⟧ 標記的文字圖層");
    return;
  }

  let ok = 0;
  const failures = [];
  for (const node of targets) {
    try {
      await processNode(node);
      ok++;
    } catch (e) {
      failures.push({ id: node.id, name: node.name, reason: e.message || String(e) });
    }
  }

  if (failures.length) {
    figma.notify(`完成 ${ok} 個，${failures.length} 個需要手動處理`);
    showFailures(failures, ok); // 保持 plugin 開著，讓你點清單
  } else {
    figma.closePlugin(`全部完成：已替換 ${ok} 個文字圖層 ✅`);
  }
}

main().catch(e => figma.closePlugin("執行失敗：" + (e.message || e)));
