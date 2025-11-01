/* Minimal DesignSphere core functionality
   - SVG canvas with basic shapes
   - Drag, add shapes, connect, save/load, export PNG
   - Zoom, pan, grid toggle, theme toggle
   - Undo/Redo (simple stack)
*/

(() => {
  const svg = document.getElementById('canvas');
  const viewport = document.getElementById('viewport');
  const gridSvg = document.getElementById('grid');
  const container = document.getElementById('canvasContainer');
  const minimap = document.getElementById('minimap');
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  const statusEl = document.querySelector('.status');
  const clearBtn = document.getElementById('clearBtn');
  const saveBtn = document.getElementById('saveBtn');
  const loadBtn = document.getElementById('loadBtn');
  const exportPngBtn = document.getElementById('exportPngBtn');
  const templateSelect = document.getElementById('templateSelect');
  // themeToggle removed (light-only UI)
  const gridToggle = document.getElementById('gridToggle');
  const diagramName = document.getElementById('diagramName');
  const stats = document.getElementById('stats');
  const props = document.getElementById('properties');
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');

  // state
  const state = {
    mode: 'select',
    shapes: [],
    connectors: [],
    selected: null,
    view:{x:0,y:0,scale:1}
  };

  // undo stack
  const undoStack = [];
  const redoStack = [];
  function pushUndo() { undoStack.push(JSON.stringify(serialize())); if(undoStack.length>100) undoStack.shift(); redoStack.length=0 }

  // helpers
  function uid(prefix='id'){return prefix+Math.random().toString(36).slice(2,9)}

  function createDefs(){
    const defs = document.createElementNS('http://www.w3.org/2000/svg','defs');
  const marker = document.createElementNS('http://www.w3.org/2000/svg','marker');
  marker.setAttribute('id','arrow');marker.setAttribute('markerWidth','10');marker.setAttribute('markerHeight','10');marker.setAttribute('refX','8');marker.setAttribute('refY','3');marker.setAttribute('orient','auto');
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M0,0 L0,6 L9,3 z');path.setAttribute('fill','var(--accent)');
    marker.appendChild(path);defs.appendChild(marker);svg.appendChild(defs);
    // create a group for connectors
    const connectorLayer = document.createElementNS('http://www.w3.org/2000/svg','g');
    connectorLayer.setAttribute('id','connectors');
    viewport.appendChild(connectorLayer);
  }

  function drawGrid(){
    gridSvg.innerHTML='';
    const w=container.clientWidth, h=container.clientHeight;
    const step=20;
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    for(let x=0;x<w;x+=step){
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');
      line.setAttribute('x1',x);line.setAttribute('y1',0);line.setAttribute('x2',x);line.setAttribute('y2',h);line.setAttribute('stroke','var(--border)');line.setAttribute('stroke-width',1);
      g.appendChild(line);
    }
    for(let y=0;y<h;y+=step){
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');
      line.setAttribute('x1',0);line.setAttribute('y1',y);line.setAttribute('x2',w);line.setAttribute('y2',y);line.setAttribute('stroke','var(--border)');line.setAttribute('stroke-width',1);
      g.appendChild(line);
    }
    gridSvg.appendChild(g);
  }

  function updateStats(){ stats.textContent = `Shapes: ${state.shapes.length}` }

  function addShape(type, x=100, y=100, w=120, h=60, text='New'){ pushUndo(); const id=uid('s'); const g = document.createElementNS('http://www.w3.org/2000/svg','g'); g.classList.add('shape'); g.setAttribute('data-id',id); g.setAttribute('transform',`translate(${x},${y})`);
    // shape background uses CSS variables for dark/light contrast
  // use CSS variables so shapes update automatically with theme
  const fillVar = 'var(--shape-fill)';
  const strokeVar = 'var(--shape-stroke)';
    if(type==='rect'){
      const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');rect.setAttribute('width',w);rect.setAttribute('height',h);rect.setAttribute('rx',6);rect.setAttribute('fill',fillVar);rect.setAttribute('stroke',strokeVar);g.appendChild(rect);
    } else if(type==='ellipse'){
      const el=document.createElementNS('http://www.w3.org/2000/svg','ellipse');el.setAttribute('cx',w/2);el.setAttribute('cy',h/2);el.setAttribute('rx',w/2);el.setAttribute('ry',h/2);el.setAttribute('fill',fillVar);el.setAttribute('stroke',strokeVar);g.appendChild(el);
    } else if(type==='diamond'){
      const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');poly.setAttribute('points',`${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}`);poly.setAttribute('fill',fillVar);poly.setAttribute('stroke',strokeVar);g.appendChild(poly);
    } else if(type==='text'){
      // text-only
      const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('x',0);t.setAttribute('y',0);t.classList.add('label');t.textContent=text;g.appendChild(t);
    }
    const label=document.createElementNS('http://www.w3.org/2000/svg','text');label.classList.add('label');label.setAttribute('x',8);label.setAttribute('y',20);label.textContent=text;g.appendChild(label);
    viewport.appendChild(g);
    makeDraggable(g);
    // create connector handles (edge midpoints)
    createHandles(g, id, w, h);
    state.shapes.push({id,type,x,y,w,h,text});
    updateStats();
    selectShape(id);
  }

  // create small connector handles on shape edges
  function createHandles(g, id, w, h){
    const edges = ['left','right','top','bottom'];
    edges.forEach(edge=>{
      const c = document.createElementNS('http://www.w3.org/2000/svg','circle');
      c.classList.add('conn-handle');
      c.setAttribute('r',6);
      // position relative to shape local coords
      let cx=0, cy=0;
      if(edge==='left'){ cx=0; cy=h/2 }
      if(edge==='right'){ cx=w; cy=h/2 }
      if(edge==='top'){ cx=w/2; cy=0 }
      if(edge==='bottom'){ cx=w/2; cy=h }
      c.setAttribute('cx', cx); c.setAttribute('cy', cy);
      c.setAttribute('data-edge', edge);
      c.addEventListener('mousedown', (ev)=>{
        ev.stopPropagation(); ev.preventDefault(); const start = edgeMidpointForShape(id, edge); startConnectorDrag(id, start.x, start.y);
      });
      g.appendChild(c);
    });
  }

  function edgeMidpointForShape(id, edge){ const s = state.shapes.find(x=>x.id===id); if(!s) return {x: s.x, y: s.y}; const b = getShapeBBox(s); if(!b) return {x: s.x, y: s.y}; if(edge==='left') return {x: b.x, y: b.y + b.height/2}; if(edge==='right') return {x: b.x + b.width, y: b.y + b.height/2}; if(edge==='top') return {x: b.x + b.width/2, y: b.y}; return {x: b.x + b.width/2, y: b.y + b.height}; }

  // convert client (mouse) coords to viewport coordinates
  function clientToViewport(clientX, clientY){ const rect = svg.getBoundingClientRect(); const vx = (clientX - rect.left - state.view.x) / state.view.scale; const vy = (clientY - rect.top - state.view.y) / state.view.scale; return {x: vx, y: vy}; }

  // start dragging a live connector from a shape
  function startConnectorDrag(sourceId, startX, startY){
    let live = document.createElementNS('http://www.w3.org/2000/svg','path'); live.setAttribute('class','live-connector'); live.setAttribute('stroke',getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#2563eb'); live.setAttribute('stroke-width','3'); live.setAttribute('fill','none'); live.setAttribute('pointer-events','none'); viewport.appendChild(live);
    function moveHandler(e){ const p = clientToViewport(e.clientX, e.clientY); live.setAttribute('d', `M${startX},${startY} L ${p.x},${p.y}`); }
    function upHandler(e){ window.removeEventListener('mousemove', moveHandler); window.removeEventListener('mouseup', upHandler); // determine target under pointer
      // try to find a shape at the mouse position
      const el = document.elementFromPoint(e.clientX, e.clientY);
      let target = null;
      if(el){ const shapeEl = el.closest ? el.closest('[data-id]') : findAncestorWithDataId(el); if(shapeEl){ const tid = shapeEl.getAttribute('data-id'); if(tid && tid!==sourceId) target = tid; } }
      live.remove();
      if(target){ addConnector(sourceId, target); pushUndo(); renderConnectors(); }
    }
    window.addEventListener('mousemove', moveHandler);
    window.addEventListener('mouseup', upHandler);
  }

  function makeDraggable(node){
    let startX, startY, tx, ty, dragging=false;
    node.addEventListener('mousedown', e=>{
      if(state.mode==='connector' || state.mode==='eraser') return;
      e.preventDefault(); const id=node.getAttribute('data-id'); selectShape(id);
      startX = e.clientX; startY = e.clientY; const t = node.getAttribute('transform')||'translate(0,0)'; const m = t.match(/translate\(([-0-9.]+),?\s*([-0-9.]+)\)/); tx = m?parseFloat(m[1]):0; ty=m?parseFloat(m[2]):0; dragging=true;
    });
    window.addEventListener('mousemove', e=>{
      if(!dragging) return; e.preventDefault(); const dx = e.clientX - startX; const dy = e.clientY - startY; node.setAttribute('transform',`translate(${tx+dx},${ty+dy})`);
      // if multi-select, move other selected shapes together
      if(state.selected && Array.isArray(state.selected) && state.selected.length>1){
        const dx = e.clientX - startX; const dy = e.clientY - startY;
        state.selected.forEach(sid=>{ const g = viewport.querySelector(`[data-id='${sid}']`); if(!g) return; if(g===node) return; const t = g.getAttribute('transform')||'translate(0,0)'; const m = t.match(/translate\(([-0-9.]+),?\s*([-0-9.]+)\)/); const ox = m?parseFloat(m[1]):0; const oy = m?parseFloat(m[2]):0; g.setAttribute('transform',`translate(${ox+dx},${oy+dy})`); });
      }
    });
  window.addEventListener('mouseup', e=>{ if(dragging){dragging=false; // update state
    const id=node.getAttribute('data-id'); const t = node.getAttribute('transform'); const m = t.match(/translate\(([-0-9.]+),?\s*([-0-9.]+)\)/); const sx=parseFloat(m[1]), sy=parseFloat(m[2]); const s = state.shapes.find(s=>s.id===id); if(s){ s.x=sx; s.y=sy } pushUndo(); renderConnectors(); }
  });
  }

  // helper to get bounding box in viewport coords
  function getShapeBBox(s){ const g = viewport.querySelector(`[data-id='${s.id}']`); if(!g) return null; const bbox = g.getBBox(); const t = g.getAttribute('transform')||'translate(0,0)'; const m = t.match(/translate\(([-0-9.]+),?\s*([-0-9.]+)\)/); const tx = m?parseFloat(m[1]):0; const ty = m?parseFloat(m[2]):0; return {x: bbox.x+tx, y: bbox.y+ty, width: bbox.width, height: bbox.height}; }

  function selectShape(id){ state.selected = id; // highlight svg
    // deselect any connectors
    Array.from(viewport.querySelectorAll('.connector')).forEach(p=>p.classList.remove('selected'));
    Array.from(viewport.querySelectorAll('.shape')).forEach(g=>{ if(Array.isArray(id)? id.includes(g.getAttribute('data-id')) : g.getAttribute('data-id')===id) g.classList.add('selected'); else g.classList.remove('selected') });
    renderProperties();
  }

  function renderProperties(){
    if(!state.selected){ props.innerHTML='Select a shape or connector to edit properties.'; return }
    // support multi-select
    if(Array.isArray(state.selected)){
      props.innerHTML = `<div>${state.selected.length} selected</div>`;
      const delBtn = document.createElement('button'); delBtn.textContent='Delete selected'; delBtn.addEventListener('click',()=>{ state.selected.forEach(id=>removeShape(id)); state.selected=null; renderProperties(); });
      props.appendChild(delBtn);
      return;
    }
    // if a connector selected (ids are created with prefix 'c'), show connector properties
    if(typeof state.selected === 'string' && state.selected.startsWith('c')){
      const c = state.connectors.find(x=>x.id===state.selected); if(!c) return; props.innerHTML = '';
      const fromLabel = document.createElement('div'); fromLabel.textContent = 'From: ' + (state.shapes.find(s=>s.id===c.from)?.text || c.from);
      const toLabel = document.createElement('div'); toLabel.textContent = 'To: ' + (state.shapes.find(s=>s.id===c.to)?.text || c.to);
      const colorLabel = document.createElement('div'); colorLabel.innerHTML = `Color: <input id='connColor' type='color' value='#${getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().replace('#','')||'#2563eb'}'/>`;
      const widthLabel = document.createElement('div'); widthLabel.innerHTML = `Width: <input id='connWidth' type='number' value='3' min='1' max='10'/>`;
      const delBtn = document.createElement('button'); delBtn.textContent='Delete Connector'; delBtn.addEventListener('click',()=>{ state.connectors = state.connectors.filter(cc=>cc.id!==c.id); renderConnectors(); state.selected=null; renderProperties(); pushUndo(); });
      props.appendChild(fromLabel); props.appendChild(toLabel); props.appendChild(colorLabel); props.appendChild(widthLabel); props.appendChild(delBtn);
      document.getElementById('connColor').addEventListener('input', (e)=>{ const val=e.target.value; const p = viewport.querySelector(`[data-id='${c.id}']`); if(p) p.setAttribute('stroke', val); pushUndo(); });
      document.getElementById('connWidth').addEventListener('input', (e)=>{ const val=e.target.value; const p = viewport.querySelector(`[data-id='${c.id}']`); if(p) p.setAttribute('stroke-width', val); pushUndo(); });
      return;
    }
    const s = state.shapes.find(x=>x.id===state.selected); if(!s) return; props.innerHTML = '';
    const nameLabel = document.createElement('div'); nameLabel.innerHTML = `Text: <input id='propText' value='${s.text || ''}'/>`;
    const fillLabel = document.createElement('div'); fillLabel.innerHTML = `Fill: <input id='propFill' type='color' value='${s.fill || '#ffffff'}'/>`;
    const delBtn = document.createElement('button'); delBtn.textContent='Delete'; delBtn.addEventListener('click',()=>{ removeShape(s.id); pushUndo(); });
    props.appendChild(nameLabel); props.appendChild(fillLabel); props.appendChild(delBtn);
    document.getElementById('propText').addEventListener('input', (e)=>{ s.text = e.target.value; const g = viewport.querySelector(`[data-id='${s.id}']`); if(g){ const t = g.querySelector('.label'); if(t) t.textContent = s.text } pushUndo() });
    document.getElementById('propFill').addEventListener('input', (e)=>{ const val=e.target.value; const g = viewport.querySelector(`[data-id='${s.id}']`); if(g){ const shapeEl = g.querySelector('rect,ellipse,polygon'); if(shapeEl) shapeEl.setAttribute('fill',val) } s.fill = val; pushUndo() });
    }

  function removeShape(id){ pushUndo(); const idx = state.shapes.findIndex(s=>s.id===id); if(idx>-1) state.shapes.splice(idx,1); const el = viewport.querySelector(`[data-id='${id}']`); if(el) el.remove(); state.selected=null; updateStats(); renderProperties(); renderConnectors(); }

  function serialize(){ return {shapes:state.shapes, connectors:state.connectors, name:diagramName.value, view:state.view, timestamp: Date.now()} }
  function deserialize(obj){ // clear
    viewport.querySelectorAll('.shape').forEach(n=>n.remove()); state.shapes.length=0; state.connectors.length=0; state.selected=null;
    (obj.shapes||[]).forEach(s=>{ addShape(s.type, s.x, s.y, s.w, s.h, s.text) }); diagramName.value = obj.name || 'Untitled'; updateStats(); if(obj.view) setView(obj.view.x||0,obj.view.y||0,obj.view.scale||1);
    // connectors will be re-created after shapes are added
    if(obj.connectors) state.connectors = obj.connectors; renderConnectors(); }

  function setView(x,y,scale){ state.view.x=x; state.view.y=y; state.view.scale=scale; viewport.setAttribute('transform',`translate(${x},${y}) scale(${scale})`); }

  function saveLocal(){ const data=serialize(); localStorage.setItem('designsphere.save', JSON.stringify(data)); localStorage.setItem('designsphere.save.timestamp', Date.now()); status('Saved locally'); }
  function loadLocal(){ const raw=localStorage.getItem('designsphere.save'); if(!raw){ alert('Nothing saved.'); return } const obj=JSON.parse(raw); deserialize(obj); status('Loaded from localStorage'); }

  // export/import JSON file
  function exportJSON(){ const data = serialize(); const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}); saveAs(blob, (diagramName.value||'diagram') + '.design.json'); }
  function importJSONFile(file){ const reader = new FileReader(); reader.onload = ()=>{ try{ const obj = JSON.parse(reader.result); deserialize(obj); status('Imported diagram file'); }catch(err){ alert('Invalid JSON file'); } }; reader.readAsText(file); }

  function exportPNG(){ // render SVG to canvas then export
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas'); canvas.width = container.clientWidth; canvas.height = container.clientHeight; const ctx=canvas.getContext('2d'); const img = new Image(); const blob = new Blob([svgData], {type:'image/svg+xml;charset=utf-8'}); const url = URL.createObjectURL(blob);
    img.onload = ()=>{ ctx.fillStyle = getComputedStyle(document.body).backgroundColor; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(img,0,0); URL.revokeObjectURL(url); canvas.toBlob(b=>{ saveAs(b, (diagramName.value||'diagram')+'.png') }); };
    img.src = url;
  }

  // attach basic events
  document.querySelectorAll('.tool').forEach(btn=>{
    btn.addEventListener('click', ()=>{ document.querySelectorAll('.tool').forEach(t=>t.classList.remove('active')); btn.classList.add('active'); state.mode = btn.getAttribute('data-tool') || 'select'; });
  });

  saveBtn.addEventListener('click', async ()=>{ // Ask for filename and save to server or download
    const suggested = (diagramName.value || 'diagram').replace(/\s+/g,'-');
    const name = prompt('Save diagram as (name only, without extension):', suggested);
    if(!name) return;
    // try to save to server
    try{
      const res = await fetch('http://localhost:3000/save', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name: name + '.json', data: serialize()})});
      const json = await res.json(); if(json.ok){ status('Saved to server: '+json.file); return; }
    }catch(err){ /* server not available */ }
    // fallback: download JSON
    const blob = new Blob([JSON.stringify(serialize(), null, 2)], {type:'application/json'});
    saveAs(blob, (name||'diagram') + '.json');
    status('Downloaded '+ (name||'diagram') + '.json');
  });
  loadBtn.addEventListener('click', ()=>{ // open local file picker so user can choose file from folder (dynamic input)
    const inp = document.createElement('input'); inp.type='file'; inp.accept='.json'; inp.title='Import diagram JSON file'; inp.onchange = (e)=>{ const f = e.target.files && e.target.files[0]; if(f) importJSONFile(f); }; inp.click();
  });
  exportPngBtn.addEventListener('click', exportPNG);
  if(exportJsonBtn) exportJsonBtn.addEventListener('click', exportJSON);
  if(clearBtn) clearBtn.addEventListener('click', ()=>{ if(confirm('Clear entire workspace? This cannot be undone.')){ viewport.querySelectorAll('.shape').forEach(n=>n.remove()); const connectors = viewport.querySelector('#connectors'); if(connectors) connectors.innerHTML=''; state.shapes.length=0; state.connectors.length=0; state.selected=null; updateStats(); renderProperties(); status('Workspace cleared'); } });

  // Tip modal: show on every refresh
  const tipModal = document.getElementById('tipModal');
  const tipClose = document.getElementById('tipClose');
  if(tipClose){ tipClose.addEventListener('click', ()=>{ if(tipModal){ tipModal.classList.add('hidden'); tipModal.setAttribute('aria-hidden','true'); } }); }
  if(tipModal){ // show every refresh
    setTimeout(()=>{ tipModal.classList.remove('hidden'); tipModal.setAttribute('aria-hidden','false'); }, 300);
  }

  function status(msg, timeout=1600){ if(statusEl) { statusEl.textContent = msg; setTimeout(()=>{ if(statusEl) statusEl.textContent='Ready'; }, timeout); } }

  // autosave to localStorage every 20s
  setInterval(()=>{ try{ saveLocal(); }catch(e){} }, 20000);

  // no server-backed browser UI; save attempts server POST then falls back to download

  templateSelect.addEventListener('change', e=>{
    const t = e.target.value; if(t==='flowchart'){ // preload some
      addShape('rect',50,80,140,60,'Start'); addShape('diamond',250,80,100,80,'Decision'); addShape('rect',450,80,140,60,'Process');
    } else if(t==='er'){
      addShape('rect',80,120,160,80,'Entity'); addShape('rect',320,120,160,80,'Entity');
    } else if(t==='dfd'){
      addShape('ellipse',120,140,120,80,'External'); addShape('rect',320,140,160,90,'Process');
    }
    e.target.value='none';
  });

  // populate quick color palette
  (function createColorPalette(){
    const palette = document.getElementById('colorPalette'); if(!palette) return; const colors = ['#ffffff','#f8b195','#f67280','#c06c84','#6c5b7b','#355c7d','#6fb98f','#ffd166','#06d6a0','#118ab2',
      '#ff6b6b','#ff9f1c','#ffbf69','#8ac4d0','#4cc9f0','#4361ee','#8338ec','#3a86ff','#2ec4b6','#7f5af0'];
    colors.forEach(c=>{ const sw = document.createElement('div'); sw.className='color-swatch'; sw.style.background = c; sw.setAttribute('data-color',c); sw.title = c; sw.addEventListener('click', ()=>{
      // apply to selected shape
      if(Array.isArray(state.selected)) return; const sId = state.selected; if(!sId) return; const g = viewport.querySelector(`[data-id='${sId}']`); if(!g) return; const shapeEl = g.querySelector('rect,ellipse,polygon'); if(shapeEl) shapeEl.setAttribute('fill', c); // update state
      const s = state.shapes.find(x=>x.id===sId); if(s) s.fill = c; pushUndo();
    }); palette.appendChild(sw); });
  })();

  // theme toggle removed — light theme only

  gridToggle.addEventListener('change', e=>{ gridSvg.style.display = e.target.checked ? 'block' : 'none' });

  // drag-from-palette to canvas
  document.querySelectorAll('.draggable').forEach(btn=>{
    btn.addEventListener('dragstart', (ev)=>{ ev.dataTransfer.setData('text/plain', btn.getAttribute('data-shape')); });
  });
  svg.addEventListener('dragover', (ev)=>{ ev.preventDefault(); });
  svg.addEventListener('drop', (ev)=>{ ev.preventDefault(); const shape = ev.dataTransfer.getData('text/plain'); const rect = svg.getBoundingClientRect(); const x = (ev.clientX - rect.left) - (state.view.x / state.view.scale); const y = (ev.clientY - rect.top) - (state.view.y / state.view.scale); if(shape) addShape(shape, x, y); });

  undoBtn.addEventListener('click', ()=>{
    if(undoStack.length===0) return; redoStack.push(JSON.stringify(serialize())); const raw = undoStack.pop(); const obj = JSON.parse(raw); deserialize(obj);
  });
  redoBtn.addEventListener('click', ()=>{ if(redoStack.length===0) return; undoStack.push(JSON.stringify(serialize())); const raw=redoStack.pop(); deserialize(JSON.parse(raw)); });

  // keyboard shortcuts
  window.addEventListener('keydown', (e)=>{
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s'){ e.preventDefault(); saveLocal(); }
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); undoBtn.click(); }
    if(e.key==='Delete'){ if(state.selected){ if(Array.isArray(state.selected)){ state.selected.slice().forEach(id=>removeShape(id)); } else removeShape(state.selected); } }
  });

  // initial setup
  createDefs(); drawGrid(); window.addEventListener('resize', drawGrid);
  // theme settings removed — always use light theme for now


  // quick add by double click (adjust to viewport coords)
  svg.addEventListener('dblclick', (e)=>{ const rect = svg.getBoundingClientRect(); const x = (e.clientX - rect.left - state.view.x) / state.view.scale; const y = (e.clientY - rect.top - state.view.y) / state.view.scale; if(state.mode==='rect' || state.mode==='select'){ addShape('rect', x-60, y-30); } else if(state.mode==='ellipse'){ addShape('ellipse', x-60, y-30); } else if(state.mode==='diamond'){ addShape('diamond', x-50, y-30); } else if(state.mode==='text'){ addShape('text', x, y, 0,0,'Text'); } });

  // multi-select rectangle and clear selection when clicking empty space
  let marquee = null; let marqueeStart = null;
  svg.addEventListener('mousedown', (e)=>{
    if(e.target===svg){
      // start marquee selection
      const rect = svg.getBoundingClientRect(); const x = (e.clientX - rect.left - state.view.x) / state.view.scale; const y = (e.clientY - rect.top - state.view.y) / state.view.scale;
      marqueeStart = {x,y};
      marquee = document.createElementNS('http://www.w3.org/2000/svg','rect'); marquee.setAttribute('class','marquee'); marquee.setAttribute('x',x); marquee.setAttribute('y',y); marquee.setAttribute('width',0); marquee.setAttribute('height',0); viewport.appendChild(marquee);
      const onmove = (ev)=>{ const rx = (ev.clientX - rect.left - state.view.x) / state.view.scale; const ry = (ev.clientY - rect.top - state.view.y) / state.view.scale; const x0=Math.min(rx,marqueeStart.x); const y0=Math.min(ry,marqueeStart.y); const w=Math.abs(rx-marqueeStart.x); const h=Math.abs(ry-marqueeStart.y); marquee.setAttribute('x',x0); marquee.setAttribute('y',y0); marquee.setAttribute('width',w); marquee.setAttribute('height',h); };
      const onup = (ev)=>{ window.removeEventListener('mousemove', onmove); window.removeEventListener('mouseup', onup); // select shapes inside
        const box = marquee.getBBox(); const selectedIds = [];
        state.shapes.forEach(s=>{ const b = getShapeBBox(s); if(!b) return; if(b.x >= box.x && b.y >= box.y && (b.x+b.width) <= (box.x+box.width) && (b.y+b.height) <= (box.y+box.height)){ selectedIds.push(s.id); } });
        if(selectedIds.length) { state.selected = selectedIds; Array.from(viewport.querySelectorAll('.shape')).forEach(g=>{ if(selectedIds.includes(g.getAttribute('data-id'))) g.classList.add('selected'); else g.classList.remove('selected'); }); }
        marquee.remove(); marquee=null; marqueeStart=null; renderProperties(); };
      window.addEventListener('mousemove', onmove); window.addEventListener('mouseup', onup);
    }
  });

  // small startup sample
  addShape('rect',120,60,160,70,'Welcome'); addShape('ellipse',340,200,140,80,'Input');

  // zoom & pan (mouse wheel zoom, middle drag pan)
  let isPanning=false, panStart=null;
  svg.addEventListener('wheel', (e)=>{ e.preventDefault(); const delta = -e.deltaY; const scaleFactor = delta>0?1.1:0.9; const oldScale = state.view.scale; const rect = svg.getBoundingClientRect(); const cx = (e.clientX - rect.left - state.view.x)/oldScale; const cy = (e.clientY - rect.top - state.view.y)/oldScale; const newScale = Math.max(0.2, Math.min(4, oldScale * scaleFactor)); state.view.scale = newScale; // adjust view.x,y so zoom focusses on cursor
    state.view.x = (e.clientX - rect.left) - cx*newScale; state.view.y = (e.clientY - rect.top) - cy*newScale; viewport.setAttribute('transform',`translate(${state.view.x},${state.view.y}) scale(${state.view.scale})`);
    drawMinimap();
  }, {passive:false});
  svg.addEventListener('mousedown', (e)=>{ if(e.button===1){ isPanning=true; panStart={x:e.clientX - state.view.x, y:e.clientY - state.view.y}; e.preventDefault(); } });
  window.addEventListener('mousemove', (e)=>{ if(isPanning){ state.view.x = e.clientX - panStart.x; state.view.y = e.clientY - panStart.y; viewport.setAttribute('transform',`translate(${state.view.x},${state.view.y}) scale(${state.view.scale})`); drawMinimap(); } });
  window.addEventListener('mouseup', (e)=>{ if(isPanning) isPanning=false; });

  // minimap render (very small preview)
  function drawMinimap(){ if(!minimap) return; // create a tiny snapshot by cloning viewport
    minimap.innerHTML=''; const clone = viewport.cloneNode(true); // remove handles etc by keeping shapes only
    const box = svg.getBoundingClientRect(); const scale = Math.min(minimap.clientWidth/box.width, minimap.clientHeight/box.height, 0.25);
    const miniSvg = document.createElementNS('http://www.w3.org/2000/svg','svg'); miniSvg.setAttribute('width','100%'); miniSvg.setAttribute('height','100%'); miniSvg.appendChild(clone); minimap.appendChild(miniSvg);
  }

  // connectors: draw and update
  function selectConnector(id){ // deselect shapes
    state.selected = id;
    Array.from(viewport.querySelectorAll('.shape')).forEach(g=>g.classList.remove('selected'));
    // highlight connector
    Array.from(viewport.querySelectorAll('.connector')).forEach(p=>{ if(p.getAttribute('data-id')===id) p.classList.add('selected'); else p.classList.remove('selected') });
    renderProperties();
  }

  function renderConnectors(){ const layer = viewport.querySelector('#connectors'); if(!layer) return; layer.innerHTML=''; state.connectors.forEach(c=>{
    const p = document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('class','connector'); p.setAttribute('data-id',c.id);
    const from = state.shapes.find(s=>s.id===c.from); const to = state.shapes.find(s=>s.id===c.to); if(!from||!to) return;
    const a = anchorPoint(from, to); const b = anchorPoint(to, from);
    p.setAttribute('d',`M${a.x},${a.y} L ${b.x},${b.y}`);
    const strokeColor = c.color || (getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#6b7280');
    const strokeW = c.width || 2;
    p.setAttribute('stroke', strokeColor); p.setAttribute('stroke-width', strokeW); p.setAttribute('fill','none'); p.setAttribute('marker-end','url(#arrow)'); p.style.cursor='pointer';
    p.addEventListener('mouseover', ()=>{ p.setAttribute('stroke-width','4'); p.setAttribute('stroke','var(--accent)'); });
    p.addEventListener('mouseout', ()=>{ if(!p.classList.contains('selected')){ p.setAttribute('stroke-width','2'); p.setAttribute('stroke','var(--muted)'); } else { p.setAttribute('stroke','var(--accent)'); p.setAttribute('stroke-width','3'); } });
    p.addEventListener('click', (e)=>{ e.stopPropagation(); selectConnector(c.id); });
    layer.appendChild(p);
  }); }

  function anchorPoint(sfrom, sto){ const b = getShapeBBox(sfrom); const bt = getShapeBBox(sto); if(!b||!bt) return {x: sfrom.x+10, y: sfrom.y+10}; // choose nearest edge midpoint
    const cx = b.x + b.width/2; const cy = b.y + b.height/2; const tx = bt.x + bt.width/2; const ty = bt.y + bt.height/2; const dx = tx-cx; const dy = ty-cy; const absdx=Math.abs(dx), absdy=Math.abs(dy);
    if(absdx>absdy){ // attach on left/right
      if(dx>0) return {x: b.x+b.width, y: cy}; else return {x: b.x, y:cy};
    } else {
      if(dy>0) return {x: cx, y: b.y+b.height}; else return {x:cx, y:b.y};
    }
  }

  function addConnector(fromId, toId, opts={}){ pushUndo(); const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2563eb'; state.connectors.push({id:uid('c'), from:fromId, to:toId, color: opts.color || accent, width: opts.width || 3}); renderConnectors(); }


})();
