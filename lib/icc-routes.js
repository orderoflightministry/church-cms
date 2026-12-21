// HTTP routes for the AI Council and the local AI engine, registered the way enterprise.js registers its routes.
// Every route takes the entity from the request ("main" if none), as OrdoDesk did.
const ent = (b, q) => String(b?.entity || q?.get?.('entity') || 'main');

function registerIccRoutes(route, { council, vault, ai }) {
  // Local AI engine (Ollama on 127.0.0.1:11435, local models only).
  route('GET', '/api/ai/status', async () => ({ running: ai.running(), ...(ai.running() ? await ai.models().catch(e => ({ models: [], error: e.message })) : { models: [] }) }));
  route('POST', '/api/ai/start', () => ai.start());
  route('POST', '/api/ai/stop', async () => { await ai.stop(); return { running: false }; });
  route('GET', '/api/ai/models', () => ai.models());

  // The council: state, agent detail, memory, chat, meetings, delegations, tasks and export.
  route('GET', '/api/icc/state', (b, p, q) => council().dispatch(ent(b, q), 'state'));
  route('GET', '/api/icc/export', (b, p, q) => council().dispatch(ent(b, q), 'export'));
  route('POST', '/api/icc/:op', (b, p, q) => council().dispatch(ent(b, q), p.op, b, vault()));
  // The parts of the council, each under its own path. Duties were "workflow" in OrdoDesk.
  for (const [base, prefix] of [['training', 'training-'], ['silos', 'silo-'], ['studio', 'studio-'], ['duties', 'workflow-']])
    route('POST', `/api/${base}/:op`, (b, p, q) => council().dispatch(ent(b, q), prefix + p.op, b, vault()));
}

module.exports = { registerIccRoutes };
