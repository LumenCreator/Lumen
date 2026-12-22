/* Lumen Terminal — Money Flows: where household money goes, and where rebuild money goes. */
(function (global) {
  'use strict';
  var L = global.Lumen, UIx = global.UI, el = L.el;

  var st = { tab: 'costs' };
  var TABS = [
    { v: 'costs', n: 'Cost of living' },
    { v: 'disaster', n: 'Disaster response' }
  ];
  var bodyEl = null;

  function mount(world, params) {
    params = params || {};
    if (params.tab) st.tab = params.tab;
    if (params.playbook) st.tab = 'disaster';
    global.SEC_MAINSTREET.configure(params);

    var root = el('div', { class: 'flw' });
    root.appendChild(header(world));
    bodyEl = el('div', { id: 'flw-body' });
    root.appendChild(bodyEl);
    render(world);
    return root;
  }

  function header(world) {
    var tabRow = el('div', { class: 'anl-tabs' });
    TABS.forEach(function (t) {
      tabRow.appendChild(el('button', {
        class: 'anl-tab' + (st.tab === t.v ? ' on' : ''), text: t.n,
        onclick: function () { st.tab = t.v; render(world); }
      }));
    });
    return UIx.panel('Money Flows', { icon: '💰', class: 'p-flwset' }, [tabRow]);
  }

  function render(world) {
    var root = L.$('.flw');
    if (root) root.replaceChild(header(world), root.firstChild);
    if (!bodyEl) return;
    L.clear(bodyEl);
    global.SEC_MAINSTREET.render(bodyEl, world, st.tab);
  }

  UIx.register('flows', { mount: mount });
})(window);
