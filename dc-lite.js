// Small stand-in for the design canvas runtime, so the exported pages run as plain static HTML.
// It covers only what these pages use: <helmet>, {{ holes }}, <sc-for>, refs, on* events, setState on text.
(function () {
  const HOLE = /^\s*\{\{\s*([\w$.]+)\s*\}\}\s*$/;
  const get = (scope, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), scope);

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this.__update) this.__update();
    }
  }

  function boot() {
    const root = document.querySelector('x-dc');
    const src = document.querySelector('script[data-dc-script]');
    if (!root || !src) return;
    const helmet = root.querySelector('helmet');
    if (helmet) { [...helmet.childNodes].forEach((n) => document.head.appendChild(n)); helmet.remove(); }
    root.style.display = 'contents';

    const Component = new Function('DCLogic', src.textContent + '\nreturn Component;')(DCLogic);
    const comp = new Component({});
    let vals = comp.renderVals();
    const bindings = []; // text nodes bound to component values, refreshed on setState

    function walk(node, scope, top) {
      if (node.nodeType === 3) {
        const m = node.nodeValue.match(HOLE);
        if (m) {
          const v = get(scope, m[1]);
          node.nodeValue = v == null ? '' : String(v);
          if (top) bindings.push([node, m[1]]);
        }
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'SC-FOR') {
        const list = get(scope, node.getAttribute('list').match(HOLE)[1]) || [];
        const as = node.getAttribute('as');
        const frag = document.createDocumentFragment();
        list.forEach((item) => {
          const s = Object.assign(Object.create(scope), { [as]: item });
          [...node.childNodes].forEach((c) => {
            const copy = c.cloneNode(true);
            frag.appendChild(copy);
            walk(copy, s, false);
          });
        });
        node.replaceWith(frag);
        return;
      }
      [...node.attributes].forEach((a) => {
        const m = a.value.match(HOLE);
        if (!m) return;
        const v = get(scope, m[1]);
        node.removeAttribute(a.name);
        if (a.name === 'ref') { if (typeof v === 'function') v(node); }
        else if (a.name.startsWith('on')) { if (typeof v === 'function') node.addEventListener(a.name.slice(2).toLowerCase(), v); }
        else if (a.name === 'style' && v && typeof v === 'object') Object.assign(node.style, v);
        else if (v != null && v !== false) node.setAttribute(a.name, v === true ? '' : v);
      });
      [...node.childNodes].forEach((c) => walk(c, scope, top));
    }

    walk(root, vals, true);
    comp.__update = () => {
      vals = comp.renderVals();
      bindings.forEach(([n, p]) => { const v = get(vals, p); n.nodeValue = v == null ? '' : String(v); });
    };
    if (comp.componentDidMount) comp.componentDidMount();
    window.addEventListener('pagehide', () => comp.componentWillUnmount && comp.componentWillUnmount());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
