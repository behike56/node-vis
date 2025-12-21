<script lang="ts">
  import { parseToGraphWithDiagnostics } from "./lib/ir/parse";
  import { layout } from "./lib/render/layout";
  import { onMount, onDestroy } from "svelte";
  import { loadTextFromFile, saveAsText, saveText, exportJson } from "./lib/persist";

  let text = `# minimal DSL
    service web
    service api
    service auth
    service db
    web -> api
    api -> auth
    api -> db
    auth -> db
    `;
  let showIR = true;

  $: diag = parseToGraphWithDiagnostics(text);
  $: graph = diag.graph;
  $: errors = diag.errors;
  $: view = layout(graph);
  $: irJson = JSON.stringify({ graph, errors }, null, 2);

  // ====== state ======
  let currentPath: string | null = null;
  let status = "";

  // ====== handlers ======
  async function onOpen() {
    try {
      const r = await loadTextFromFile();
      if (!r) return;

      currentPath = r.path;
      text = r.text;
      status = `opened: ${currentPath}`;
    } catch (e) {
      console.error(e);
      status = `Open failed: ${String(e)}`;
    }
  }

  async function onSave() {
    try {
      if (currentPath) {
        await saveText(currentPath, text);
        status = `saved: ${currentPath}`;
      } else {
        await onSaveAs();
      }
    } catch (e) {
      console.error(e);
      status = `Save failed: ${String(e)}`;
    }
  }

  async function onSaveAs() {
    try {
      const p = await saveAsText(text, currentPath ?? undefined);
      if (p) {
        currentPath = p;
        status = `saved: ${p}`;
      }
    } catch (e) {
      console.error(e);
      status = `Save As failed: ${String(e)}`;
    }
  }
  async function onExportIR() {
    try {
      const p = await exportJson(irJson, "sysviz-ir.json");
      if (p) status = `exported IR: ${p}`;
    } catch (e) {
      console.error(e);
      status = `Export failed: ${String(e)}`;
    }
  }

  // ====== keyboard shortcuts ======
  onMount(() => {
    const handler = (ev: KeyboardEvent) => {
      const isMac = navigator.platform.toLowerCase().includes("mac");
      const mod = isMac ? ev.metaKey : ev.ctrlKey;

      if (mod && ev.key.toLowerCase() === "o") {
        ev.preventDefault();
        onOpen();
      }
      if (mod && ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        onSave();
      }
      if (mod && ev.shiftKey && ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        onSaveAs();
      }
    };

    window.addEventListener("keydown", handler);
    onDestroy(() => window.removeEventListener("keydown", handler));
  });

  let editorEl: HTMLTextAreaElement | null = null;

  // text から「各行の開始オフセット」を作る（1-based line に対応）
  $: lineStarts = (() => {
    const starts = [0]; // line1 starts at 0
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\n") starts.push(i + 1);
    }
    return starts;
  })();

  function jumpToLine(line: number) {
    if (!editorEl) return;

    const idx = Math.max(1, Math.min(line, lineStarts.length)); // clamp
    const start = lineStarts[idx - 1] ?? 0;
    const end = (idx < lineStarts.length ? lineStarts[idx] : text.length);

    // 行末の改行は選択に含めない
    const endNoNewline = Math.max(start, end - (text[end - 1] === "\n" ? 1 : 0));

    editorEl.focus();

    // まず行全体を選択して目立たせる
    editorEl.setSelectionRange(start, endNoNewline);

    // ざっくりスクロール（行高×(line-1) 付近へ）
    const style = getComputedStyle(editorEl);
    const lh = parseFloat(style.lineHeight || "18") || 18;
    editorEl.scrollTop = Math.max(0, (idx - 1) * lh - editorEl.clientHeight * 0.3);

    // 背景フラッシュ
    flash();

    // 少し後にカーソルを行頭へ戻す（好みで外してOK）
    window.setTimeout(() => {
      if (!editorEl) return;
      editorEl.setSelectionRange(start, start);
    }, 280);
  }

  // ジャンプした行を一瞬ハイライト（背景フラッシュ）
  let flashEditor = false;
  let flashTimer: number | null = null;

  function flash() {
    flashEditor = false; // 連打でもアニメが毎回走るように
    requestAnimationFrame(() => {
      flashEditor = true;
      if (flashTimer) window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => (flashEditor = false), 350);
    });
  }
</script>

<header>
  <div class="toolbar">
    <h1 class="logo">SysViz</h1>
    <div class="actions">
      <button on:click={onOpen}>Open</button>
      <button on:click={onSave}>Save</button>
      <button on:click={onSaveAs}>Save As…</button>
      <button on:click={onExportIR}>Export IR JSON…</button>
    </div>
    <span class="status">{status}</span>
  </div>
</header>

<main class="main">
  <!-- 左パネル: Input + ShowIR -->
  <aside class="left-panel">
    <section class="input-section">
      <h2>Input</h2>
      <textarea   
        bind:this={editorEl}
        bind:value={text}
        spellcheck="false"
        class:flash={flashEditor}>
      </textarea>
      <div class="meta">
        <span>nodes: {graph.nodes.length}</span>
        <span>edges: {graph.edges.length}</span>
        <span class:hasErrors={errors.length > 0}>errors: {errors.length}</span>
      </div>

      {#if errors.length > 0}
        <div class="errors">
          <div class="errors-title">Parse errors</div>
          <ul>
            {#each errors as err}
              <li class="error-item">
                <button type="button" class="error-btn" on:click={() => jumpToLine(err.line)}>
                  <strong>L{err.line}:</strong> {err.message}
                  <div class="errors-text"><code>{err.text}</code></div>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </section>

    <section class="ir-section">
      <label class="ir-toggle">
        <input type="checkbox" bind:checked={showIR} />
        <span>Show IR (JSON)</span>
      </label>
      {#if showIR}
        <pre class="ir-pre">{irJson}</pre>
      {/if}
    </section>
  </aside>

  <!-- 右パネル: Diagram -->
  <section class="right-panel">
    <h2>Diagram</h2>
    <div class="canvas">
      <svg width={view.width} height={view.height} viewBox={`0 0 ${view.width} ${view.height}`}>
        <!-- edges: from right side -> to left side -->
        {#each view.edges as e}
          <line
            x1={e.from.x + view.nodeW}
            y1={e.from.y + view.nodeH / 2}
            x2={e.to.x}
            y2={e.to.y + view.nodeH / 2}
          />
        {/each}

        <!-- nodes -->
        {#each view.nodes as n}
          <g transform={`translate(${n.x}, ${n.y})`}>
            <rect x="0" y="0" width={view.nodeW} height={view.nodeH} rx="10" />
            <text x={view.nodeW / 2} y={view.nodeH / 2 + 5} text-anchor="middle">
              {n.label}
            </text>
          </g>
        {/each}
      </svg>
    </div>
  </section>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, -apple-system, sans-serif;
    background: #f5f7fa;
  }

  /* ===== Header ===== */
  header {
    background: #1a1a2e;
    color: #fff;
    padding: 0 20px;
    height: 56px;
    display: flex;
    align-items: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
  }

  .logo {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.5px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .actions button {
    background: #3a3a5c;
    color: #fff;
    border: none;
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
    transition: background 0.2s;
  }

  .actions button:hover {
    background: #5a5a8c;
  }

  .status {
    margin-left: auto;
    font-size: 12px;
    color: #aaa;
  }

  /* ===== Main Layout ===== */
  .main {
    display: grid;
    grid-template-columns: 380px 1fr;
    height: calc(100vh - 56px);
  }

  /* ===== Left Panel ===== */
  .left-panel {
    display: flex;
    flex-direction: column;
    background: #fff;
    border-right: 1px solid #e0e4ea;
    overflow: hidden;
  }

  .input-section {
    display: flex;
    flex-direction: column;
    padding: 16px;
    flex: 1;
    min-height: 0;
  }

  .input-section h2 {
    margin: 0 0 12px 0;
    font-size: 14px;
    font-weight: 600;
    color: #333;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  textarea {
    flex: 1;
    width: 100%;
    resize: none;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.5;
    padding: 12px;
    border: 1px solid #e0e4ea;
    border-radius: 8px;
    background: #fafbfc;
    box-sizing: border-box;
    color: #1a1a2e;
  }

  textarea:focus {
    outline: none;
    border-color: #5a5a8c;
    box-shadow: 0 0 0 3px rgba(90, 90, 140, 0.1);
  }

  textarea.flash {
    animation: flash-bg 0.35s ease-out;
  }

  @keyframes flash-bg {
    0% { background: #fff5c2; }
    100% { background: #fafbfc; } /* あなたのtextareaの通常背景に合わせる */
  }

  .meta {
    display: flex;
    gap: 16px;
    color: #888;
    font-size: 12px;
    margin-top: 8px;
  }

  .meta .hasErrors {
    color: #b00020;
    font-weight: 600;
  }

  .errors {
    margin-top: 10px;
    padding: 12px;
    border: 1px solid #ffd7de;
    background: #fff5f7;
    border-radius: 10px;
    overflow: auto;
    max-height: 22vh;
  }

  .errors-title {
    font-size: 12px;
    font-weight: 700;
    color: #b00020;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin-bottom: 8px;
  }

  .errors ul {
    margin: 0;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .errors li {
    font-size: 12px;
    color: #4b1b1b;
  }

  .error-btn {
    all: unset;
    display: block;
    width: 100%;
    text-align: left;
    cursor: pointer;
    border-radius: 4px;
    padding: 4px 6px;
    margin: -4px -6px;
  }

  .error-btn:hover {
    background: rgba(176, 0, 32, 0.08);
  }

  .error-btn:focus-visible {
    outline: 2px solid #b00020;
    outline-offset: 2px;
  }

  .errors-text {
    margin-top: 4px;
    opacity: 0.9;
  }

  .errors-text code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    background: rgba(0,0,0,0.04);
    padding: 2px 6px;
    border-radius: 6px;
  }

  /* ===== IR Section ===== */
  .ir-section {
    border-top: 1px solid #e0e4ea;
    padding: 16px;
    max-height: 40%;
    display: flex;
    flex-direction: column;
  }

  .ir-toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: #555;
    cursor: pointer;
    user-select: none;
  }

  .ir-toggle input[type="checkbox"] {
    width: 16px;
    height: 16px;
    accent-color: #5a5a8c;
  }

  .ir-pre {
    margin: 12px 0 0 0;
    padding: 12px;
    border: 1px solid #e0e4ea;
    border-radius: 8px;
    background: #fafbfc;
    overflow: auto;
    flex: 1;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    line-height: 1.4;
    white-space: pre;
    color: #444;
  }

  /* ===== Right Panel (Diagram) ===== */
  .right-panel {
    display: flex;
    flex-direction: column;
    padding: 16px;
    overflow: hidden;
  }

  .right-panel h2 {
    margin: 0 0 12px 0;
    font-size: 14px;
    font-weight: 600;
    color: #333;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .canvas {
    flex: 1;
    background: #fff;
    border: 1px solid #e0e4ea;
    border-radius: 12px;
    overflow: auto;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  }

  svg {
    display: block;
  }

  line {
    stroke: #888;
    stroke-width: 2;
  }

  rect {
    fill: #fff;
    stroke: #1a1a2e;
    stroke-width: 2;
  }

  text {
    fill: #1a1a2e;
    font-size: 13px;
    font-weight: 500;
  }

  .error-item {
    cursor: pointer;
  }

  .error-item:hover {
    text-decoration: underline;
  }
</style>
