import { useEffect, useMemo, useRef, useState } from 'react';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { deleteDoc, listDocs, saveDoc } from './db';
import { buildShareUrl, readShareFromHash } from './share';
import { SlidesView, makeSlide } from './SlidesView';
import type { DocRecord } from './types';

type RibbonTab = 'Home' | 'Insert' | 'Layout' | 'Review';

const FONTS = [
  'Georgia',
  'Inter',
  'Arial',
  'Times New Roman',
  'Trebuchet MS',
  'Courier New',
];

function makeDoc(partial?: Partial<DocRecord>): DocRecord {
  return {
    id: crypto.randomUUID(),
    kind: 'doc',
    title: 'Untitled document',
    html: '<h1>Welcome to DoczElite</h1><p>Start typing, insert tables, or click <b>Share</b>.</p>',
    header: 'DoczElite',
    footer: 'Confidential',
    updatedAt: Date.now(),
    comments: [],
    snapshots: [],
    ...partial,
  };
}

function extractHeadings(html: string): { level: string; text: string }[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(parsed.querySelectorAll('h1, h2, h3'))
    .map((el) => ({ level: el.tagName, text: (el.textContent ?? '').trim() }))
    .filter((h) => h.text.length > 0);
}

function countWords(doc: DocRecord | null): number {
  if (!doc) return 0;
  if (doc.kind === 'deck') {
    const text = (doc.slides ?? [])
      .map((s) => `${s.title} ${s.body}`)
      .join(' ')
      .trim();
    return text ? text.split(/\s+/).length : 0;
  }
  const parsed = new DOMParser().parseFromString(doc.html, 'text/html');
  const text = (parsed.body.textContent ?? '').trim();
  return text ? text.split(/\s+/).length : 0;
}
export function App() {
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [tab, setTab] = useState<RibbonTab>('Home');
  const [zoom, setZoom] = useState<number>(100);
  const [landscape, setLandscape] = useState<boolean>(false);
  const [findText, setFindText] = useState<string>('');
  const [replaceText, setReplaceText] = useState<string>('');
  const [status, setStatus] = useState<string>('Ready');
  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeId) ?? null,
    [docs, activeId],
  );

  useEffect(() => {
    (async () => {
      const stored = await listDocs();
      const shared = readShareFromHash();

      if (shared) {
        const imported = makeDoc({
          kind: shared.kind,
          title: `${shared.title} (Shared)`,
          html: shared.html,
          slides: shared.slides,
          header: shared.header,
          footer: shared.footer,
        });
        await saveDoc(imported);
        window.history.replaceState(null, '', window.location.pathname);
        setDocs([imported, ...stored]);
        setActiveId(imported.id);
        setStatus('Opened shared link');
        return;
      }

      if (stored.length === 0) {
        const first = makeDoc();
        await saveDoc(first);
        setDocs([first]);
        setActiveId(first.id);
        return;
      }

      setDocs(stored);
      setActiveId(stored[0].id);
    })();
  }, []);

  useEffect(() => {
    if (!editorRef.current || !activeDoc || activeDoc.kind === 'deck') return;
    if (editorRef.current.innerHTML !== activeDoc.html) {
      editorRef.current.innerHTML = activeDoc.html;
    }
  }, [activeDoc?.id, activeDoc?.kind]);

  function updateActive(mutator: (doc: DocRecord) => DocRecord, instant = false) {
    if (!activeDoc) return;
    const next = { ...mutator(activeDoc), updatedAt: Date.now() };
    setDocs((prev) => prev.map((d) => (d.id === next.id ? next : d)));
    setStatus('Saving...');

    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    const commit = async () => {
      await saveDoc(next);
      setStatus('Saved to IndexedDB');
    };

    if (instant) {
      void commit();
    } else {
      saveTimer.current = window.setTimeout(() => void commit(), 250);
    }
  }

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      updateActive((d) => ({ ...d, html }));
    }
  }

  async function handleNewDoc() {
    const created = makeDoc({
      title: `Document ${docs.length + 1}`,
      html: '<h1>New Document</h1><p></p>',
    });
    await saveDoc(created);
    setDocs((prev) => [created, ...prev]);
    setActiveId(created.id);
  }

  async function handleNewDeck() {
    const created = makeDoc({
      kind: 'deck',
      title: `ElitePoint ${docs.length + 1}`,
      html: '',
      slides: [makeSlide(1), makeSlide(2)],
    });
    await saveDoc(created);
    setDocs((prev) => [created, ...prev]);
    setActiveId(created.id);
  }

  async function handleDeleteDoc(id: string) {
    await deleteDoc(id);
    const remaining = docs.filter((d) => d.id !== id);
    if (remaining.length === 0) {
      const fresh = makeDoc();
      await saveDoc(fresh);
      setDocs([fresh]);
      setActiveId(fresh.id);
      return;
    }
    setDocs(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
  }

  function insertTable() {
    const tableHtml =
      '<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead>' +
      '<tbody><tr><td>Cell</td><td>Cell</td><td>Cell</td></tr></tbody></table><p></p>';
    exec('insertHTML', tableHtml);
  }

  function insertImage(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        exec('insertImage', reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleReplaceAll() {
    if (!activeDoc || activeDoc.kind === 'deck' || !findText) return;
    const html = activeDoc.html.split(findText).join(replaceText);
    if (editorRef.current) editorRef.current.innerHTML = html;
    updateActive((d) => ({ ...d, html }), true);
    setStatus(`Replaced "${findText}"`);
  }

  function addComment() {
    const selection = window.getSelection()?.toString().trim() ?? '';
    const text = window.prompt('Comment text:');
    if (!text) return;
    updateActive(
      (d) => ({
        ...d,
        comments: [
          {
            id: crypto.randomUUID(),
            quote: selection || 'Document note',
            text,
            createdAt: Date.now(),
            resolved: false,
          },
          ...d.comments,
        ],
      }),
      true,
    );
  }

  function saveSnapshot() {
    updateActive(
      (d) => ({
        ...d,
        snapshots: [
          { id: crypto.randomUUID(), savedAt: Date.now(), html: d.html },
          ...d.snapshots.slice(0, 14),
        ],
      }),
      true,
    );
    setStatus('Snapshot saved');
  }

  async function copyShareLink() {
    if (!activeDoc) return;
    const url = buildShareUrl(activeDoc);
    await navigator.clipboard.writeText(url);
    setStatus(url.length > 8000 ? 'Copied (long link—trim images)' : 'Share link copied');
  }

  function exportHtml() {
    if (!activeDoc) return;
    const body =
      activeDoc.kind === 'deck'
        ? (activeDoc.slides ?? [])
            .map((s) => `<section><h2>${s.title}</h2><pre>${s.body}</pre></section>`)
            .join('')
        : activeDoc.html;
    const blob = new Blob([`<!doctype html><title>${activeDoc.title}</title>${body}`], {
      type: 'text/html',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeDoc.title}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function exportDocx() {
    if (!activeDoc) return;
    const lines =
      activeDoc.kind === 'deck'
        ? (activeDoc.slides ?? []).flatMap((s) => [s.title, ...s.body.split('\n'), ''])
        : (
            new DOMParser().parseFromString(activeDoc.html, 'text/html').body.innerText || ''
          ).split('\n');
    const wordDoc = new Document({
      sections: [
        {
          children: lines.map((line) => new Paragraph({ children: [new TextRun(line)] })),
        },
      ],
    });
    const blob = await Packer.toBlob(wordDoc);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeDoc.title}.docx`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const headings = useMemo(
    () => (activeDoc?.kind === 'deck' ? [] : extractHeadings(activeDoc?.html ?? '')),
    [activeDoc?.kind, activeDoc?.html],
  );
  const words = useMemo(() => countWords(activeDoc), [activeDoc]);
  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">DoczElite</strong>
        <input
          className="title-input"
          value={activeDoc?.title ?? ''}
          onChange={(e) => updateActive((d) => ({ ...d, title: e.target.value }))}
          aria-label="Document title"
        />
        <button onClick={copyShareLink}>Share</button>
        <button onClick={exportDocx}>.docx</button>
        <button onClick={exportHtml}>.html</button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </header>

      <nav className="ribbon">
        <div className="ribbon-tabs">
          {(['Home', 'Insert', 'Layout', 'Review'] as RibbonTab[]).map((name) => (
            <button
              key={name}
              className={tab === name ? 'active' : ''}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>

        <div className="ribbon-tools">
          {tab === 'Home' && (
            <>
              <select
                aria-label="Font family"
                defaultValue="Georgia"
                onChange={(e) => exec('fontName', e.target.value)}
              >
                {FONTS.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>
              <button onClick={() => exec('formatBlock', 'P')}>Normal</button>
              <button onClick={() => exec('formatBlock', 'H1')}>H1</button>
              <button onClick={() => exec('formatBlock', 'H2')}>H2</button>
              <button onClick={() => exec('bold')}><b>B</b></button>
              <button onClick={() => exec('italic')}><i>I</i></button>
              <button onClick={() => exec('underline')}><u>U</u></button>
              <button onClick={() => exec('strikeThrough')}><s>S</s></button>
              <button onClick={() => exec('insertUnorderedList')}>Bullets</button>
              <button onClick={() => exec('insertOrderedList')}>Numbered</button>
              <button onClick={() => exec('justifyLeft')}>Left</button>
              <button onClick={() => exec('justifyCenter')}>Center</button>
              <button onClick={() => exec('justifyRight')}>Right</button>
              <button onClick={() => exec('undo')}>Undo</button>
              <button onClick={() => exec('redo')}>Redo</button>
            </>
          )}

          {tab === 'Insert' && (
            <>
              <button onClick={insertTable}>Table</button>
              <button onClick={() => exec('insertHorizontalRule')}>Divider</button>
              <button
                onClick={() => {
                  const url = window.prompt('Link URL:');
                  if (url) exec('createLink', url);
                }}
              >
                Link
              </button>
              <label className="file-btn">
                Image
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    insertImage(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
            </>
          )}

          {tab === 'Layout' && (
            <>
              <button onClick={() => setLandscape((v) => !v)}>
                {landscape ? 'Landscape' : 'Portrait'}
              </button>
              <button onClick={() => setZoom((z) => Math.max(70, z - 10))}>-</button>
              <span>{zoom}%</span>
              <button onClick={() => setZoom((z) => Math.min(140, z + 10))}>+</button>
              <input
                placeholder="Header"
                value={activeDoc?.header ?? ''}
                onChange={(e) => updateActive((d) => ({ ...d, header: e.target.value }))}
              />
              <input
                placeholder="Footer"
                value={activeDoc?.footer ?? ''}
                onChange={(e) => updateActive((d) => ({ ...d, footer: e.target.value }))}
              />
            </>
          )}

          {tab === 'Review' && (
            <>
              <button onClick={addComment}>Add comment</button>
              <button onClick={saveSnapshot}>Save snapshot</button>
              <input
                placeholder="Find"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
              />
              <input
                placeholder="Replace"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
              />
              <button onClick={handleReplaceAll}>Replace all</button>
            </>
          )}
        </div>
      </nav>

      <div className="workspace">
        <aside className="sidebar">
          <div className="side-head">
            <strong>Docs</strong>
            <div>
              <button onClick={handleNewDoc}>+ New</button>
              <button onClick={handleNewDeck}>+ Slides</button>
            </div>
          </div>

          {docs.map((doc) => (
            <div key={doc.id} className={`doc-row ${doc.id === activeId ? 'active' : ''}`}>
              <button className="doc-pick" onClick={() => setActiveId(doc.id)}>
                {doc.title}
              </button>
              <button onClick={() => handleDeleteDoc(doc.id)} aria-label="Delete">
                ×
              </button>
            </div>
          ))}

          <h4>Outline</h4>
          <ul className="outline">
            {headings.map((h, i) => (
              <li key={`${h.text}-${i}`} className={h.level.toLowerCase()}>
                {h.text}
              </li>
            ))}
          </ul>
        </aside>

        {activeDoc?.kind === 'deck' ? (
          <SlidesView
            slides={activeDoc.slides ?? [makeSlide(1)]}
            onChange={(slides) => updateActive((d) => ({ ...d, slides }))}
          />
        ) : (
          <main className="canvas">
            <article
              className={`page ${landscape ? 'landscape' : ''}`}
              style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
            >
              <div className="running">{activeDoc?.header}</div>
              <div
                ref={editorRef}
                className="editor"
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => {
                  const html = e.currentTarget.innerHTML;
                  updateActive((d) => ({ ...d, html }));
                }}
              />
              <div className="running">{activeDoc?.footer}</div>
            </article>
          </main>
        )}

        <aside className="rail">
          <h4>Comments</h4>
          {activeDoc?.comments.map((c) => (
            <div key={c.id} className="card">
              <div><em>"{c.quote}"</em></div>
              <p>{c.text}</p>
              <button
                onClick={() =>
                  updateActive(
                    (d) => ({
                      ...d,
                      comments: d.comments.filter((item) => item.id !== c.id),
                    }),
                    true,
                  )
                }
              >
                Resolve
              </button>
            </div>
          ))}

          <h4>Snapshots</h4>
          {activeDoc?.snapshots.map((s) => (
            <div key={s.id} className="card">
              <div>{new Date(s.savedAt).toLocaleTimeString()}</div>
              <button
                onClick={() => {
                  if (editorRef.current) editorRef.current.innerHTML = s.html;
                  updateActive((d) => ({ ...d, html: s.html }), true);
                }}
              >
                Restore
              </button>
            </div>
          ))}
        </aside>
      </div>

      <footer className="statusbar">
        <span>{words} words</span>
        <span>{status}</span>
      </footer>
    </div>
  );
}
