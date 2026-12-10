import { useEffect, useState } from 'react';
import type { SlideItem } from './types';

interface Props {
  slides: SlideItem[];
  onChange: (next: SlideItem[]) => void;
}

export function makeSlide(index: number): SlideItem {
  return {
    id: crypto.randomUUID(),
    title: index === 1 ? 'Deck Title' : `Slide ${index}`,
    body: index === 1 ? 'Subtitle or presenter name' : '• Key point\n• Supporting detail',
    notes: '',
    theme: 'light',
  };
}

export function SlidesView({ slides, onChange }: Props) {
  const [selectedId, setSelectedId] = useState<string>(slides[0]?.id ?? '');
  const [presenting, setPresenting] = useState<boolean>(false);

  const index = Math.max(0, slides.findIndex((s) => s.id === selectedId));
  const current = slides[index] ?? slides[0];

  useEffect(() => {
    if (!current && slides[0]) setSelectedId(slides[0].id);
  }, [current, slides]);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      if (e.key === 'ArrowRight' && index < slides.length - 1) {
        setSelectedId(slides[index + 1].id);
      }
      if (e.key === 'ArrowLeft' && index > 0) {
        setSelectedId(slides[index - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, index, slides]);

  if (!current) return null;

  function updateCurrent(patch: Partial<SlideItem>) {
    onChange(slides.map((s) => (s.id === current.id ? { ...s, ...patch } : s)));
  }

  function addSlide() {
    const created = makeSlide(slides.length + 1);
    onChange([...slides, created]);
    setSelectedId(created.id);
  }

  function deleteSlide(id: string) {
    if (slides.length <= 1) return;
    const next = slides.filter((s) => s.id !== id);
    onChange(next);
    if (selectedId === id) setSelectedId(next[0].id);
  }

  return (
    <main className={`slides-wrap ${presenting ? 'presenting' : ''}`}>
      {!presenting && (
        <div className="slides-bar">
          <button onClick={addSlide}>+ Slide</button>
          <button onClick={() => deleteSlide(current.id)}>Delete slide</button>
          <select
            aria-label="Slide theme"
            value={current.theme}
            onChange={(e) => updateCurrent({ theme: e.target.value as SlideItem['theme'] })}
          >
            <option value="light">Light</option>
            <option value="navy">Navy</option>
            <option value="sand">Sand</option>
          </select>
          <button onClick={() => setPresenting(true)}>Present</button>
        </div>
      )}

      <div className="slides-body">
        {!presenting && (
          <div className="slides-strip">
            {slides.map((s, i) => (
              <button
                key={s.id}
                className={`thumb theme-${s.theme} ${s.id === current.id ? 'active' : ''}`}
                onClick={() => setSelectedId(s.id)}
              >
                <span>{i + 1}</span>
                <strong>{s.title || 'Untitled'}</strong>
              </button>
            ))}
          </div>
        )}

        <div className="slide-stage">
          <section className={`slide-card theme-${current.theme}`}>
            {presenting ? (
              <>
                <h1>{current.title}</h1>
                <div className="slide-text">{current.body}</div>
              </>
            ) : (
              <>
                <input
                  className="slide-title"
                  value={current.title}
                  onChange={(e) => updateCurrent({ title: e.target.value })}
                  placeholder="Slide title"
                />
                <textarea
                  className="slide-editor"
                  value={current.body}
                  onChange={(e) => updateCurrent({ body: e.target.value })}
                  placeholder="Add bullet points..."
                />
              </>
            )}
          </section>

          {presenting ? (
            <div className="present-controls">
              <button disabled={index === 0} onClick={() => setSelectedId(slides[index - 1].id)}>
                Prev
              </button>
              <span>{index + 1} / {slides.length}</span>
              <button
                disabled={index >= slides.length - 1}
                onClick={() => setSelectedId(slides[index + 1].id)}
              >
                Next
              </button>
              <button onClick={() => setPresenting(false)}>Exit</button>
            </div>
          ) : (
            <textarea
              className="speaker-notes"
              value={current.notes}
              onChange={(e) => updateCurrent({ notes: e.target.value })}
              placeholder="Speaker notes"
            />
          )}
        </div>
      </div>
    </main>
  );
}
