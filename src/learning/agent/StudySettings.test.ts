import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

let settings: typeof import('./StudySettings');
const globals = globalThis as any;
before(async () => {
  const bundle = await build({
    entryPoints: [new URL('./StudySettings.tsx', import.meta.url).pathname], bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    plugins: [{ name: 'settings-react', setup(build) {
      build.onResolve({filter: /^react$/}, () => ({path: 'react', namespace: 'fixture'}));
      build.onResolve({filter: /^react\/jsx-runtime$/}, () => ({path: 'jsx', namespace: 'fixture'}));
      build.onLoad({filter: /.*/, namespace: 'fixture'}, args => ({contents: args.path === 'jsx'
        ? 'export const jsx=(type,props,key)=>({type,props,key}); export const jsxs=jsx;'
        : 'export const useState=(...args)=>globalThis.__settingsReact.useState(...args); export const useRef=(...args)=>globalThis.__settingsReact.useRef(...args); export const useEffect=(...args)=>globalThis.__settingsReact.useEffect(...args); export const useId=()=>globalThis.__settingsReact.useId();'}));
    }}],
  });
  settings = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
});

function mount(component: (props: any) => any) {
  const slots: any[] = []; let cursor = 0; let effects: (() => void)[] = [];
  globals.__settingsReact = {
    useState(initial: any) { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial; return [slots[index], (next: any) => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }]; },
    useRef(initial: any) { const index = cursor++; if (!(index in slots)) slots[index] = {current: initial}; return slots[index]; },
    useEffect(effect: () => void, deps: any[]) { const index = cursor++; if (!slots[index] || deps.some((value, i) => !Object.is(value, slots[index][i]))) effects.push(effect); slots[index] = deps; },
    useId() { return `settings-${cursor++}`; },
  };
  const hooks = globals.__settingsReact;
  return (props: any) => { globals.__settingsReact = hooks; cursor = 0; effects = []; const tree = component(props); for (const effect of effects) effect(); return tree; };
}
function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
const routine = {enabled: true, timezone: 'Asia/Kolkata', time: '19:00', days: [1, 2, 3, 4, 5], kind: 'lecture' as const};

test('routine polling preserves edits and a real saved change refreshes the form', () => {
  const render = mount(settings.RoutinePanel);
  const props = {routine, busy: false, onAction: async () => {}};
  let tree = render(props);
  nodes(tree).find(node => node.type === 'input' && node.props.type === 'time').props.onChange({target: {value: '21:30'}});
  tree = render({...props, routine: JSON.parse(JSON.stringify(routine))});
  assert.equal(nodes(tree).find(node => node.props?.type === 'time').props.value, '21:30');
  const updated = {...props, routine: {...routine, time: '18:00'}};
  render(updated); tree = render(updated);
  assert.equal(nodes(tree).find(node => node.props?.type === 'time').props.value, '18:00');
});

test('failed routine save preserves draft and exposes retryable error', async () => {
  const render = mount(settings.RoutinePanel);
  const props = {routine, busy: false, onAction: async () => {throw new Error('Please retry.');}};
  let tree = render(props);
  nodes(tree).find(node => node.props?.type === 'time').props.onChange({target: {value: '21:30'}});
  tree = render(props);
  await nodes(tree).find(node => node.type === 'form').props.onSubmit({preventDefault() {}});
  tree = render(props);
  assert.equal(nodes(tree).find(node => node.props?.type === 'time').props.value, '21:30');
  assert.equal(nodes(tree).find(node => node.props?.role === 'alert').props.children, 'Please retry.');
});

test('routine presets apply selected days without changing time or timezone', () => {
  const render = mount(settings.RoutinePanel);
  const props = {routine, busy: false, onAction: async () => {}};
  let tree = render(props);
  nodes(tree).find(node => node.type === 'select').props.onChange({target: {value: 'retrieval'}});
  tree = render(props);
  assert.deepEqual(nodes(tree).filter(node => node.type === 'input' && node.props.type === 'checkbox').slice(1).map(node => node.props.checked), [true, false, false, false, false, false, false]);
  assert.equal(nodes(tree).find(node => node.props?.type === 'time').props.value, routine.time);
  nodes(tree).find(node => node.type === 'select').props.onChange({target: {value: 'gaps'}});
  tree = render(props);
  assert.deepEqual(nodes(tree).filter(node => node.type === 'input' && node.props.type === 'checkbox').slice(1).map(node => node.props.checked), [false, true, true, true, true, true, false]);
  assert.deepEqual(routine.days, [1, 2, 3, 4, 5]);
});

test('memory correction failures keep typed text, and forget targets the exact memory', async () => {
  const calls: any[] = [];
  const observation = {key: 'focus_span', kind: 'preference' as const, statement: 'I prefer short blocks.', adjustment: 'Use shorter blocks.', evidence: [{requestId: 'r', sessionId: 's', quote: 'I prefer short blocks.', at: '2026-10-29T10:00:00Z'}]};
  const panel = settings.MemoryPanel({memory: {observations: [observation]}, busy: false, onAction: async () => {}});
  const item = nodes(panel).find(node => typeof node.type === 'function');
  const render = mount(item.type);
  const props = {observation, busy: false, onAction: async (tool: any) => {calls.push(tool); throw new Error('Please retry.');}};
  let tree = render(props);
  nodes(tree).find(node => node.type === 'button' && node.props.children === 'Correct').props.onClick();
  tree = render(props);
  nodes(tree).find(node => node.type === 'textarea').props.onChange({target: {value: 'I now prefer longer blocks.'}});
  tree = render(props);
  nodes(tree).find(node => node.type === 'form').props.onSubmit({preventDefault() {}});
  await new Promise(resolve => setTimeout(resolve, 0));
  tree = render({...props, observation: {...observation}});
  assert.equal(nodes(tree).find(node => node.type === 'textarea').props.value, 'I now prefer longer blocks.');
  assert.equal(calls[0].args.statement, 'I now prefer longer blocks.');
  nodes(tree).find(node => node.type === 'button' && node.props.children === 'Cancel').props.onClick();
  tree = render(props);
  nodes(tree).find(node => node.type === 'button' && node.props.children === 'Forget').props.onClick();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls[1], {name: 'update_learning_memory', args: {key: 'focus_span', topic: undefined, forget: true}});
});
