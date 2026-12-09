// 정적 배포용 미니 런타임: .dc.html 컴포넌트(템플릿 + Component 클래스)를 브라우저에서 그대로 실행한다.
// - {{hole}} 치환, sc-for / sc-if / dc-import, on* 이벤트, setState → 다시 그리기(가상 DOM 비교로 필요한 곳만 갱신)
(function () {
  'use strict';
  var C = window.__DC_COMPONENTS__ || {};
  var SVGNS = 'http://www.w3.org/2000/svg';
  var BOOL = { checked: 1, disabled: 1, selected: 1, readonly: 1, required: 1, multiple: 1, hidden: 1 };
  var PROPS = { value: 1, checked: 1, disabled: 1, selected: 1 };
  var WHOLE = /^\{\{([^}]+)\}\}$/;

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^'.*'$|^".*"$/.test(expr)) return expr.slice(1, -1);
    var v = scope, ks = expr.split('.');
    for (var i = 0; i < ks.length; i++) { if (v == null) return undefined; v = v[ks[i]]; }
    return v;
  }
  function interp(s, scope) { return s.replace(/\{\{([^}]+)\}\}/g, function (_, e) { var v = lookup(e, scope); return v == null ? '' : String(v); }); }
  function camel(s) { return s.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }

  // ── 컴포넌트 클래스 ──
  var dirty = false, rendering = false;
  function schedule() { if (rendering) { dirty = true; return; } if (!dirty) { dirty = true; requestAnimationFrame(flush); } }
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (o) { if (typeof o === 'function') o = o(this.state, this.props); Object.assign(this.state, o || {}); schedule(); };
  DCLogic.prototype.forceUpdate = function () { schedule(); };
  var classes = {};
  function cls(name) {
    if (!classes[name]) {
      var c = C[name];
      classes[name] = new Function('DCLogic', c.code + '\n;return Component;')(DCLogic);
    }
    return classes[name];
  }

  // ── 렌더: 템플릿 → 가상 노드 ──
  var insts = {}, seen = {}, mounted = [];
  function renderComp(name, props, path, out) {
    var inst = insts[path];
    if (!inst || inst.__name !== name) {
      var K = cls(name); inst = new K(props); inst.__name = name; insts[path] = inst;
      if (inst.componentDidMount) mounted.push(inst);
    }
    inst.props = props; seen[path] = 1;
    var vals = inst.renderVals ? (inst.renderVals() || {}) : {};
    walk(C[name].tpl, vals, path, out, { n: 0 });
  }
  function walk(nodes, scope, path, out, ctr) {
    for (var i = 0; i < nodes.length; i++) node(nodes[i], scope, path, out, ctr);
  }
  function node(n, scope, path, out, ctr) {
    if (typeof n === 'string') { var t = interp(n, scope); if (t) out.push(t); return; }
    var tag = n[0], a = n[1], kids = n[2];
    if (tag === 'helmet') return;
    if (tag === 'sc-for') {
      var m = WHOLE.exec(a.list || ''), list = m ? lookup(m[1], scope) : [];
      (list || []).forEach(function (item, i) { var s = Object.assign({}, scope); s[a.as || 'item'] = item; s.$index = i; walk(kids, s, path + '[' + (ctr.n) + ':' + i + ']', out, ctr); });
      ctr.n++;
      return;
    }
    if (tag === 'sc-if') { var m2 = WHOLE.exec(a.value || ''), v = m2 ? lookup(m2[1], scope) : a.value; if (v) walk(kids, scope, path, out, ctr); return; }
    if (tag === 'dc-import') {
      var props = {};
      for (var k in a) { if (k === 'name' || k.indexOf('hint-') === 0) continue; var mm = WHOLE.exec(a[k]); props[camel(k)] = mm ? lookup(mm[1], scope) : interp(a[k], scope); }
      renderComp(a.name, props, path + '/' + a.name + '#' + (ctr.n++), out);
      return;
    }
    var attrs = {}, ev = {};
    for (var key in a) {
      var w = WHOLE.exec(a[key]), val = w ? lookup(w[1], scope) : interp(a[key], scope);
      if (/^on[A-Z]/.test(key)) { if (typeof val === 'function') ev[key.slice(2).toLowerCase()] = val; continue; }
      if (val === false || val == null) continue;
      if (BOOL[key] && (val === '' || val === 'false')) { if (val === 'false') continue; }
      if (key === 'href' && typeof val === 'string') val = val.replace(/^([^:#]*?)\.dc\.html$/, '$1.html');
      attrs[key] = val === true ? '' : String(val);
    }
    var ch = []; walk(kids, scope, path, ch, ctr);
    out.push({ t: tag, a: attrs, e: ev, c: ch });
  }

  // ── 가상 노드 → 실제 DOM (생성 · 비교 갱신) ──
  function evName(el, name) {
    if (name === 'change' && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|file|date|range|color)$/i.test(el.type)))) return 'input';
    if (name === 'doubleclick') return 'dblclick';
    return name;
  }
  function setEvents(el, ev) {
    var h = el.__h || (el.__h = {});
    for (var k in h) if (!ev[k]) { el.removeEventListener(evName(el, k), h[k].f); delete h[k]; }
    for (var k2 in ev) {
      if (!h[k2]) { var slot = { fn: ev[k2] }; slot.f = function (s) { return function (e) { s.fn(e); }; }(slot); h[k2] = slot; el.addEventListener(evName(el, k2), slot.f, k2 === 'wheel' ? { passive: true } : false); }
      else h[k2].fn = ev[k2];
    }
  }
  function setAttrs(el, oldA, newA, svg) {
    for (var k in oldA) if (!(k in newA)) { el.removeAttribute(k); if (PROPS[k] && !svg) { if (k === 'value') el.value = ''; else el[k] = false; } }
    for (var k2 in newA) {
      var v = newA[k2];
      if (PROPS[k2] && !svg && (k2 !== 'value' || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) {
        if (k2 === 'value') { if (el.value !== v) el.value = v; el.setAttribute('value', v); }
        else { el[k2] = true; el.setAttribute(k2, ''); }
        continue;
      }
      if (oldA[k2] !== v) el.setAttribute(k2, v);
    }
  }
  function create(v, svg) {
    if (typeof v === 'string') return document.createTextNode(v);
    var isSvg = svg || v.t === 'svg';
    var el = isSvg ? document.createElementNS(SVGNS, v.t) : document.createElement(v.t);
    v.c.forEach(function (c) { el.appendChild(create(c, isSvg && v.t !== 'foreignObject')); });
    setAttrs(el, {}, v.a, isSvg); setEvents(el, v.e);
    el.__v = v; return el;
  }
  function patchChildren(parent, oldC, newC, svg) {
    var nodes = Array.prototype.slice.call(parent.childNodes);
    for (var i = 0; i < newC.length; i++) {
      var nv = newC[i], ov = oldC[i], el = nodes[i];
      if (!el) { parent.appendChild(create(nv, svg)); continue; }
      if (typeof nv === 'string' || typeof ov === 'string' || !ov || ov.t !== nv.t) {
        if (typeof nv === 'string' && typeof ov === 'string') { if (nv !== ov) el.nodeValue = nv; continue; }
        parent.replaceChild(create(nv, svg), el); continue;
      }
      var isSvg = svg || nv.t === 'svg';
      setAttrs(el, ov.a, nv.a, isSvg); setEvents(el, nv.e); el.__v = nv;
      patchChildren(el, ov.c, nv.c, isSvg && nv.t !== 'foreignObject');
    }
    for (var j = nodes.length - 1; j >= newC.length; j--) parent.removeChild(nodes[j]);
  }

  var root, prev = [], PAGE;
  function flush() {
    dirty = false; rendering = true;
    var out = [];
    seen = {}; mounted = [];
    try { renderComp(PAGE, {}, 'root', out); } catch (err) { rendering = false; console.error(err); return; }
    for (var p in insts) if (!seen[p]) { try { if (insts[p].componentWillUnmount) insts[p].componentWillUnmount(); } catch (e) {} delete insts[p]; }
    patchChildren(root, prev, out, false); prev = out;
    rendering = false;
    var m = mounted; mounted = [];
    m.forEach(function (i) { try { i.componentDidMount(); } catch (e) { console.error(e); } });
    if (dirty) { dirty = false; schedule(); }
  }
  window.__dcStart = function (page, el) {
    PAGE = page; root = el;
    while (root.firstChild) root.removeChild(root.firstChild);   // 미리 그려둔 정적 HTML을 런타임 결과로 교체
    flush();
  };
})();
