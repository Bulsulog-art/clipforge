/**
 * Tests are hermetic. Text runs on Claude by default (lib/text-llm.ts); in
 * the suite it is pointed at the OpenAI-shaped client every test mocks
 * (vi.mock("openai")), so no test can turn into a paid Claude call, whatever
 * the shell exported for a real eval. ANTHROPIC_API_KEY and ELEVENLABS_API_KEY
 * are dropped too. Tests of the Claude path pass their own env or a fake
 * Messages API; narration and transcription tests pass a fake fetch.
 */
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ELEVENLABS_API_KEY;
process.env.LLM_PROVIDER = "openai";

// The video inspector (src/dentvid/inspect) holds every render it could not
// check, and no test of the job pipeline renders a real file: it is off here
// and switched on by its own tests (__setInspectorForTests, inspectConfig(env)).
process.env.DENTVID_INSPECT = "off";
