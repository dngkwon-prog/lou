// Helmut Newton — magazine editorial w/ free-form draggable blocks
// 6-col snap grid, persisted to localStorage.

const { useState, useEffect, useRef, useCallback, useMemo } = React;

// ─── Tweak defaults (Tweaks panel persists these to disk) ─────────────────
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "headlineTracking": -10,
  "bodyTracking": 5,
  "labelTracking": 320,
  "scriptTracking": 0,
  "bodyLeading": 1.5,
  "headlineLeading": 0.95,
  "showGuides": false,
  "columnCount": 6,
  "rowSnap": 8,
  "paperColor": "#f6f3ec",
  "inkColor": "#161410"
}/*EDITMODE-END*/;

// ─── Initial layout: { id: { col, colSpan, top, ... } } ────────────────────
// col is 0..5 (6-col grid), colSpan is # of columns, top is px from page top.
const INITIAL_LAYOUT = {
  // Top utility nav
  nav:        { col: 0, colSpan: 6, top: 0,    h: 28 },

  // Masthead
  helmut:     { col: 0, colSpan: 6, top: 56,   h: 110 },
  eyes:       { col: 0, colSpan: 2, top: 60,   h: 78 },
  neustadter: { col: 1, colSpan: 5, top: 162,  h: 80 },
  newton:     { col: 0, colSpan: 6, top: 234,  h: 110 },
  badge:      { col: 5, colSpan: 1, top: 308,  h: 56 },

  // Lede
  lede:       { col: 1, colSpan: 4, top: 380,  h: 70 },

  // First pull quote
  pull1:      { col: 0, colSpan: 6, top: 480,  h: 180 },

  // Wide hero
  hero1:      { col: 0, colSpan: 6, top: 690,  h: 280 },

  // YOUTH IN BERLIN
  l_youth:    { col: 0, colSpan: 6, top: 1000, h: 28 },
  p_youth_1:  { col: 0, colSpan: 2, top: 1040, h: 200 },
  i_youth:    { col: 2, colSpan: 2, top: 1040, h: 240 },
  p_youth_2:  { col: 4, colSpan: 2, top: 1040, h: 200 },
  cap_youth:  { col: 2, colSpan: 2, top: 1290, h: 40 },

  // SINGAPORE
  l_sg:       { col: 0, colSpan: 6, top: 1370, h: 28 },
  p_sg_1:     { col: 0, colSpan: 2, top: 1410, h: 180 },
  i_sg:       { col: 2, colSpan: 2, top: 1410, h: 220 },
  p_sg_2:     { col: 4, colSpan: 2, top: 1410, h: 180 },

  // AUSTRALIA
  l_au:       { col: 0, colSpan: 6, top: 1670, h: 28 },
  p_au_1:     { col: 0, colSpan: 3, top: 1710, h: 160 },
  p_au_2:     { col: 3, colSpan: 3, top: 1710, h: 160 },

  // Second pull quote (right aligned)
  pull2:      { col: 0, colSpan: 6, top: 1900, h: 180 },

  // Triple image row
  i_paris_1:  { col: 0, colSpan: 2, top: 2110, h: 260 },
  p_paris:    { col: 2, colSpan: 2, top: 2110, h: 220 },
  i_paris_2:  { col: 4, colSpan: 2, top: 2110, h: 260 },

  // Second triple
  i_late_1:   { col: 0, colSpan: 2, top: 2410, h: 180 },
  p_late:     { col: 2, colSpan: 2, top: 2410, h: 180 },
  i_late_2:   { col: 4, colSpan: 2, top: 2410, h: 180 },

  // Collaborations
  l_collab:   { col: 0, colSpan: 6, top: 2640, h: 28 },
  collab:     { col: 0, colSpan: 6, top: 2680, h: 380 },

  // Exhibitions
  l_exh:      { col: 0, colSpan: 6, top: 3100, h: 28 },
  exh_t1:     { col: 0, colSpan: 2, top: 3140, h: 180 },
  exh_i1:     { col: 2, colSpan: 1, top: 3140, h: 130 },
  exh_i2:     { col: 3, colSpan: 1, top: 3140, h: 130 },
  exh_t2:     { col: 4, colSpan: 2, top: 3140, h: 180 },

  // Footer
  foot:       { col: 0, colSpan: 6, top: 3380, h: 30 },
};

const PAGE_H = 3460;

// ─── Helpers ──────────────────────────────────────────────────────────────
const STORAGE_KEY = "newton-layout-v1";

function loadLayout() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_LAYOUT;
    const parsed = JSON.parse(raw);
    // merge so new blocks added in code still appear
    return { ...INITIAL_LAYOUT, ...parsed };
  } catch (e) {
    return INITIAL_LAYOUT;
  }
}
function saveLayout(layout) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layout)); }
  catch (e) {}
}

// ─── Drag hook ────────────────────────────────────────────────────────────
function useDraggable(id, layout, setLayout, gridMetrics) {
  const onPointerDown = useCallback((e) => {
    if (e.target.closest('a,button,input,textarea,select')) return;
    e.preventDefault();
    e.stopPropagation();
    const block = layout[id];
    if (!block) return;
    const { gutter, colW, gridLeft, rowSnap } = gridMetrics.current;
    const startX = e.clientX;
    const startY = e.clientY;
    const startCol = block.col;
    const startTop = block.top;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      // figure out new col by the block's left edge
      const blockLeftPx = startCol * (colW + gutter);
      const newLeftPx = blockLeftPx + dx;
      let newCol = Math.round(newLeftPx / (colW + gutter));
      newCol = Math.max(0, Math.min(6 - block.colSpan, newCol));

      let newTop = startTop + dy;
      newTop = Math.max(0, Math.round(newTop / rowSnap) * rowSnap);

      setLayout((prev) => ({
        ...prev,
        [id]: { ...prev[id], col: newCol, top: newTop }
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [id, layout, setLayout, gridMetrics]);

  return onPointerDown;
}

// ─── Resizable col-span ───────────────────────────────────────────────────
function useColSpanResize(id, layout, setLayout, gridMetrics) {
  return useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    const block = layout[id];
    const { gutter, colW } = gridMetrics.current;
    const startX = e.clientX;
    const startSpan = block.colSpan;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      let newSpan = startSpan + Math.round(dx / (colW + gutter));
      newSpan = Math.max(1, Math.min(6 - block.col, newSpan));
      setLayout((prev) => ({
        ...prev,
        [id]: { ...prev[id], colSpan: newSpan }
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [id, layout, setLayout, gridMetrics]);
}

// ─── Block component ──────────────────────────────────────────────────────
function Block({ id, layout, setLayout, gridMetrics, children, className = "", style = {} }) {
  const block = layout[id];
  if (!block) return null;
  const { gutter, colW } = gridMetrics.current || { gutter: 16, colW: 100 };
  const left = block.col * (colW + gutter);
  const width = block.colSpan * colW + (block.colSpan - 1) * gutter;
  const onDown = useDraggable(id, layout, setLayout, gridMetrics);
  const onResize = useColSpanResize(id, layout, setLayout, gridMetrics);

  return (
    <div
      className={`block ${className}`}
      data-id={id}
      style={{
        position: "absolute",
        left,
        top: block.top,
        width,
        ...style
      }}
      onPointerDown={onDown}
    >
      {children}
      <div className="block-handle-resize" onPointerDown={onResize} title="Resize columns" />
      <div className="block-id">{id}</div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────
function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [layout, setLayout] = useState(loadLayout);
  const stageRef = useRef(null);
  const gridMetrics = useRef({ gutter: 16, colW: 120, gridLeft: 0, rowSnap: 8 });

  // Recalculate column width on resize
  const [stageW, setStageW] = useState(960);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
    setStageW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cols = 6;
    const gutter = 18;
    const colW = (stageW - gutter * (cols - 1)) / cols;
    gridMetrics.current = { gutter, colW, gridLeft: 0, rowSnap: t.rowSnap };
  }, [stageW, t.rowSnap]);

  // Persist layout
  useEffect(() => { saveLayout(layout); }, [layout]);

  const resetLayout = () => {
    if (confirm("레이아웃을 처음 상태로 되돌릴까요?")) {
      setLayout(INITIAL_LAYOUT);
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const cssVars = {
    "--paper": t.paperColor,
    "--ink": t.inkColor,
    "--headline-tracking": `${t.headlineTracking / 1000}em`,
    "--body-tracking": `${t.bodyTracking / 1000}em`,
    "--label-tracking": `${t.labelTracking / 1000}em`,
    "--script-tracking": `${t.scriptTracking / 1000}em`,
    "--body-leading": t.bodyLeading,
    "--headline-leading": t.headlineLeading,
  };

  // Build column-guide overlay
  const guides = [];
  if (t.showGuides) {
    const { gutter, colW } = gridMetrics.current;
    for (let i = 0; i < 6; i++) {
      guides.push(
        <div key={i} className="guide-col" style={{
          left: i * (colW + gutter),
          width: colW,
        }} />
      );
    }
  }

  return (
    <div className="page-wrap" style={cssVars}>
      <div className="page" ref={stageRef} style={{ height: PAGE_H }}>
        {guides}

        <Block id="nav" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <nav className="topnav">
            <span>JOYOUS LIVING</span>
            <em>a journal of photographs &amp; people</em>
            <span>ARCHIVE &nbsp;·&nbsp; CONTACT</span>
          </nav>
        </Block>

        <Block id="eyes" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="eyes-img" style={{
            backgroundImage: "url('https://images.unsplash.com/photo-1502323777036-f29e3972d82f?w=900&h=400&fit=crop')",
            height: layout.eyes.h
          }} />
        </Block>

        <Block id="helmut" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="hd hd-xl">HELMUT</div>
        </Block>

        <Block id="neustadter" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="script script-xl">Neustadter</div>
        </Block>

        <Block id="newton" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="hd hd-xl">NEWTON</div>
        </Block>

        <Block id="badge" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="badge">
            <em>Berlin → Paris<br/>Fashion's<br/>provocateur</em>
          </div>
        </Block>

        <Block id="lede" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="lede">
            <strong>Helmut Newton</strong> — disquieting and magnificent —
            documented fashion, society and the erotic for more than half a
            century, transforming the magazine page with hard light, harder
            women, and an architect's sense of staging.
            <em> This is a brief reading of the work that made him.</em>
          </p>
        </Block>

        <Block id="pull1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <h2 className="pull">
            THE DESIRE TO<br/>
            BECOME <span className="script">the&nbsp;best</span> BURNED ME<br/>
            FROM THE INSIDE
          </h2>
        </Block>

        <Block id="hero1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.hero1.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=1400&h=700&fit=crop&crop=faces')"
          }} />
        </Block>

        <Block id="l_youth" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="label">YOUTH IN BERLIN</div>
        </Block>

        <Block id="p_youth_1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            He was born Helmut Neustaedter in Berlin in 1920, the second son of
            a button factory owner with a taste for evening clothes and Marlene
            Dietrich records. The household was, by his own account, theatrical,
            indulgent, and quietly preparing him for the only world he would
            ever willingly inhabit.
          </p>
          <p className="body">
            By twelve he had bought his first Box Tengor with savings hidden in
            a sock drawer; by sixteen he was apprenticed to Yva — the great
            portraitist whose Berlin studio doubled as a finishing school for
            difficult young men.
          </p>
        </Block>

        <Block id="i_youth" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_youth.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=600&h=800&fit=crop&crop=faces')"
          }} />
        </Block>

        <Block id="cap_youth" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="cap">
            Yva's studio, Schlüterstraße, c.1937. The boy at the back is Newton,
            holding a reflector he was not yet trusted to aim.
          </div>
        </Block>

        <Block id="p_youth_2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            The photograph emerged hesitantly. Newton later said it had taken
            him three years, two cameras, and a girl named Margot whose father
            owned a fabric shop, before he understood that a picture's job was
            to flatter the figure but unsettle the room.
          </p>
          <p className="body">
            Vienna and Singapore would refine it. Berlin had only suggested it.
          </p>
        </Block>

        <Block id="l_sg" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="label">SINGAPORE</div>
        </Block>
        <Block id="p_sg_1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            In December he boarded the steamer <em>Conte Rosso</em> bound for
            the East, on a transit visa good for nowhere in particular.
            Singapore in 1938 was a city of verandahs, ceiling fans, and other
            people's secrets — exactly the sort of place a young photographer
            with a bad accent and a good lens could disappear into.
          </p>
        </Block>
        <Block id="i_sg" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_sg.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1521577352947-9bb58764b69a?w=600&h=800&fit=crop')"
          }} />
        </Block>
        <Block id="p_sg_2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            He worked, briefly, for the <em>Straits Times</em>; was dismissed,
            less briefly, for what one editor called <em>a lack of decent
            restraint.</em> He drifted into portrait work for the wives of
            bankers, and for a small number of women who were not wives of
            anyone in particular.
          </p>
        </Block>

        <Block id="l_au" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="label">AUSTRALIA</div>
        </Block>
        <Block id="p_au_1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            In 1940 he was interned and shipped to Australia aboard the
            <em> Queen Mary</em>. Two years of camp and barbed wire later, he
            found himself a free man in Melbourne — a city that did not yet
            quite know what to do with him, nor he with it. He opened a studio
            above a milliner's, married the actress June Browne, and quietly
            began the long correction of his name.
          </p>
        </Block>
        <Block id="p_au_2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            By the early fifties he was photographing for <em>Australian
            Vogue</em>, then for any client who would let him put a woman in a
            doorway, in a swimming pool, on a balcony at dusk. The pictures
            travelled. By 1961 so did he — to Paris, where the work would
            finally meet a culture loud enough to hear it.
          </p>
        </Block>

        <Block id="pull2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <h2 className="pull pull-right">
            CAMERA &nbsp; CAN<br/>
            SERVE AS A <span className="script">barrier</span> BETWEEN<br/>
            ME AND REALITY.
          </h2>
        </Block>

        <Block id="i_paris_1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_paris_1.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1492106087820-71f1a00d2b11?w=600&h=800&fit=crop')"
          }} />
        </Block>
        <Block id="p_paris" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            He took his first commission in May 1961 with Wolfgang Greene, a
            German émigré who had less ambition and more patience. The pair
            photographed couture for <em>French Vogue</em> across two seasons
            before Newton was given his own pages — and proceeded, with
            characteristic cool, to put the models in trousers and the husbands
            in the doorway.
          </p>
        </Block>
        <Block id="i_paris_2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_paris_2.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1583394293214-28ded15ee548?w=600&h=800&fit=crop')"
          }} />
        </Block>

        <Block id="i_late_1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_late_1.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1504593811423-6dd665756598?w=600&h=600&fit=crop')"
          }} />
        </Block>
        <Block id="p_late" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <p className="body">
            After publishing a monograph in 1976 he photographed for
            <em> American Vogue, Stern, Egoiste,</em> and a list of fashion
            houses that grew shorter only because some of them folded. The work
            hardened, brightened, became more architectural — chrome poolsides,
            marble lobbies, a recurring vocabulary of mirrors and saddles and
            shoes left on the floor.
          </p>
        </Block>
        <Block id="i_late_2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.i_late_2.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=600&h=600&fit=crop&crop=faces')"
          }} />
        </Block>

        <Block id="l_collab" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="label">COLLABORATIONS</div>
        </Block>
        <Block id="collab" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="collab-list">
            <div>BRITISH V<span className="swash">o</span>GUE</div>
            <div>AUSTR<span className="swash">a</span>LIAN VOGUE</div>
            <div>VOGUE <span className="swash">P</span>ARIS</div>
            <div>H<span className="swash">a</span>RPER'S BAZAAR</div>
            <div>PLAYBOY</div>
            <div>MARK ARB<span className="swash">e</span>IT</div>
            <div>JU<span className="swash">s</span>T LOOMIS</div>
            <div>GEORG<span className="swash">e</span> HOLZ</div>
          </div>
        </Block>

        <Block id="l_exh" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="label">EXHIBITIONS IN 2026</div>
        </Block>
        <Block id="exh_t1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <h3 className="exh-h">White Women — Reprise</h3>
          <p className="body sm">
            The Foundation in Berlin returns to the 1976 monograph that first
            set Newton's name into critical type. New prints are shown alongside
            contact sheets, hand-edited maquettes and three of the original
            Polaroids that briefly belonged to June.
          </p>
          <p className="meta">Helmut Newton Foundation · Berlin · through Sept.</p>
        </Block>
        <Block id="exh_i1" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.exh_i1.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1496440737103-cd596325d314?w=500&h=400&fit=crop&crop=faces')"
          }} />
          <div className="cap">Bad Hotel</div>
        </Block>
        <Block id="exh_i2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="img" style={{
            height: layout.exh_i2.h,
            backgroundImage: "url('https://images.unsplash.com/photo-1488161628813-04466f872be2?w=500&h=400&fit=crop&crop=faces')"
          }} />
          <div className="cap">Saddle I, Paris 1976</div>
        </Block>
        <Block id="exh_t2" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <h3 className="exh-h">They Are Coming</h3>
          <p className="body sm">
            An overdue pairing of the famous diptych with the smaller, stranger
            work that surrounded it. Curated by Matthias Harder with new essays
            by Charlotte Cotton and a single, characteristically sharp note from
            June Newton's late notebooks.
          </p>
          <p className="meta">Fondation · Paris · opens June.</p>
        </Block>

        <Block id="foot" layout={layout} setLayout={setLayout} gridMetrics={gridMetrics}>
          <div className="foot">
            <span>© 2026 — JOYOUS LIVING</span>
            <span>ISSUE 014 · SPRING</span>
          </div>
        </Block>
      </div>

      <TweaksPanel>
        <TweakSection label="Typography" />
        <TweakSlider label="Headline tracking" value={t.headlineTracking}
          min={-50} max={50} unit="‰"
          onChange={(v) => setTweak('headlineTracking', v)} />
        <TweakSlider label="Body tracking" value={t.bodyTracking}
          min={-30} max={50} unit="‰"
          onChange={(v) => setTweak('bodyTracking', v)} />
        <TweakSlider label="Label tracking" value={t.labelTracking}
          min={0} max={500} unit="‰"
          onChange={(v) => setTweak('labelTracking', v)} />
        <TweakSlider label="Script tracking" value={t.scriptTracking}
          min={-50} max={50} unit="‰"
          onChange={(v) => setTweak('scriptTracking', v)} />
        <TweakSlider label="Body leading" value={t.bodyLeading}
          min={1.2} max={1.9} step={0.05} unit=""
          onChange={(v) => setTweak('bodyLeading', v)} />
        <TweakSlider label="Headline leading" value={t.headlineLeading}
          min={0.8} max={1.3} step={0.02} unit=""
          onChange={(v) => setTweak('headlineLeading', v)} />

        <TweakSection label="Layout" />
        <TweakToggle label="Show column guides" value={t.showGuides}
          onChange={(v) => setTweak('showGuides', v)} />
        <TweakSlider label="Row snap" value={t.rowSnap}
          min={1} max={32} step={1} unit="px"
          onChange={(v) => setTweak('rowSnap', v)} />

        <TweakSection label="Color" />
        <TweakColor label="Paper" value={t.paperColor}
          onChange={(v) => setTweak('paperColor', v)} />
        <TweakColor label="Ink" value={t.inkColor}
          onChange={(v) => setTweak('inkColor', v)} />

        <TweakSection label="Layout reset" />
        <TweakButton label="Reset all positions" onClick={resetLayout} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
