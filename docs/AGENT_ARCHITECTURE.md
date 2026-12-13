# Luminous AI — Multi-Agent Intelligence Architecture

Luminous AI uses a modular, orchestrator-driven multi-agent pipeline powered by the official `@google/genai` SDK on the Express backend.

## 1. Architecture Overview

```text
POST /api/scan (?stream=true)
   │
   ▼
[AIOrchestrator]
   ├── 1. Intent Classifier (explicit keyword/mode routing)
   ├── 2. Vision Agent (object, scene, product, text/food flags)
   ├── 3. Controlled Secondary Routing (max 3 follow-up agents)
   │      ├── OCR Agent (if document or visibleTextPresent)
   │      ├── Food Agent (if food or containsFood — labels estimates as approximate)
   │      ├── Research Agent (if product/specs — Google Search grounding when available)
   │      └── Knowledge Agent (educational context for objects/landmarks/general)
   ├── 4. Zod Structured Output Validation (`structuredAnalysisSchema`)
   └── 5. Real-Time SSE Progress Events (`eventBus.service.js`) + `agent_logs`
```

## 2. Specialized Agents

| Agent | File | Responsibility |
| :--- | :--- | :--- |
| **Vision Agent** | `server/src/agents/visionAgent.js` | Primary object recognition, scene understanding, category & confidence |
| **OCR Agent** | `server/src/agents/ocrAgent.js` | Verbatim text extraction and structured document fields |
| **Food Agent** | `server/src/agents/foodAgent.js` | Food identification, ingredient & nutrition estimates (marked approximate) |
| **Knowledge Agent** | `server/src/agents/knowledgeAgent.js` | Educational explanations and key facts |
| **Research Agent** | `server/src/agents/researchAgent.js` | External spec verification using search grounding; separates retrieved vs model context |
| **Chat Agent** | `server/src/agents/chatAgent.js` | Multi-turn conversation grounded in attached scan context and history |

## 3. Reliability & Guardrails

- **No blind fan-out**: `intentClassifier.js` routes based on explicit mode, prompt intent, and Vision flags so irrelevant agents are not invoked.
- **Circular call prevention**: `BaseAgent.run()` tracks `visitedAgents` in a `Set` to prevent infinite agent-to-agent loops.
- **Timeouts & Retries**: `withTimeout` (`AGENT_TIMEOUT_MS`) and `withRetry` (`AGENT_MAX_RETRIES`) wrap every provider call.
- **Token & Cost Telemetry**: Each agent records `input_tokens`, `output_tokens`, `duration_ms`, and `estimated_cost_usd` into `agent_logs`.
- **Real Progress Events**: `eventBus.service.js` emits genuine stage transitions (`Understanding image`, `Identifying objects`, `Extracting information`, `Gathering knowledge`, `Preparing response`) over SSE.

## 4. Adding a New Agent

1. Create `server/src/agents/myCustomAgent.js` extending `BaseAgent`.
2. Register the agent name in `server/src/config/constants.js` (`AGENT_NAMES`).
3. Register the instance in `AIOrchestrator` (`server/src/orchestrator/orchestrator.js`).
4. Add routing rules in `server/src/orchestrator/intentClassifier.js`.
5. Merge its output fields in `AIOrchestrator.#buildStructuredResponse` and add unit tests in `server/tests/agents.test.js`.
