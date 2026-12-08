import {readFileSync} from 'node:fs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const roles = ['primary', 'tonal', 'secondary', 'tertiary', 'icon', 'chip', 'segment', 'danger'];
const groups = [...roles, 'compact', 'selected', 'paper', 'dark'];
const sources = ['shell', 'commerce', 'journal'];

export function layoutStyles(journalOnly = false) {
  const files = journalOnly ? ['material-layout.css','material-journal.css'] : ['material-layout.css','material-commerce.css','material-journal.css'];
  return files.map(read).join('\n');
}

export function actionStyles(scopes = sources) {
  const selectors = Object.fromEntries(groups.map(group => [group, new Set()]));
  for (const scope of scopes) {
    const registry = JSON.parse(read('action-' + scope + '.json'));
    for (const [group, entries] of Object.entries(registry)) {
      if (!selectors[group] || !Array.isArray(entries)) throw Error('Invalid action group ' + scope + '/' + group);
      for (const selector of entries) {
        if (typeof selector !== 'string' || !selector.trim() || /[{};]/.test(selector)) throw Error('Invalid action selector ' + scope + '/' + group);
        selectors[group].add(selector);
      }
    }
  }
  const assignedRoles = new Map();
  for (const role of roles) {
    for (const selector of selectors[role]) {
      if (assignedRoles.has(selector)) {
        throw Error('Conflicting button roles for ' + selector + ': ' + assignedRoles.get(selector) + ' and ' + role);
      }
      assignedRoles.set(selector, role);
    }
    selectors[role].add('.ui-btn--' + role);
    selectors[role].add('[data-ui-action="' + role + '"]');
  }
  selectors.compact.add('.ui-btn--compact');
  selectors.paper.add('[data-ui-surface="paper"]');
  selectors.dark.add('[data-ui-surface="dark"]');
  const all = roles.flatMap(role => [...selectors[role]]);
  const choices = [...selectors.chip, ...selectors.segment];
  selectors.selected.add(':is(' + choices.join(',') + '):is([aria-pressed=true],[aria-selected=true],[aria-current=true],[aria-current=page],[aria-checked=true])');
  const material = JSON.parse(read('material-expressive.json'));
  const tokens = Object.entries(material.css).map(([name, value]) => '--md-' + name + ': ' + value + ';').join('\n');
  return read('action-system.css').replace('/* material-tokens */', tokens).replace(/@\{(\w+)\}/g, (_, group) => {
    const entries = group === 'all' ? all : selectors[group];
    if (!entries) throw Error('Unknown action style group ' + group);
    const control = group === 'paper' || group === 'dark' ? '' : ':where(button,a[href],input[type=button],input[type=submit],[role=button],[role=tab],[role=radio],[role=checkbox],[role=switch])';
    return control + ':where(' + [...entries].join(',\n') + ')';
  });
}
