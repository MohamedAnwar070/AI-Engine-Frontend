import type { ReactNode } from "react";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { Button } from "@/components/ui/button";

const TOPICS = [
  { id: "basics", title: "Projects and tools" },
  { id: "javascript", title: "JavaScript tools" },
  { id: "python", title: "Python tools" },
  { id: "http", title: "HTTP tools" },
  { id: "runs", title: "When a tool fails" },
  { id: "modes", title: "Classic, Graph and approvals" },
  { id: "api", title: "Call a project from your app" },
] as const;

const JAVASCRIPT_EXAMPLE = `async function executeNode(inputs) {
  const id = encodeURIComponent(inputs.order_id);
  const response = await fetch(\`https://api.example.com/orders/\${id}\`);
  if (!response.ok) throw new Error(\`Orders API returned \${response.status}\`);
  const order = await response.json();
  return { status: order.status };
}`;

const PYTHON_EXAMPLE = `def execute_node(inputs):
    total = inputs["price"] * inputs["quantity"]
    return {"total": round(total, 2)}`;

const HTTP_EXAMPLE = `Method:         GET
URL:            {{env:SHOP_API_URL}}/orders/{{order_id}}
Headers:        { "Authorization": "Bearer {{env:SHOP_API_KEY}}" }
Body template:  { "include": "{{include}}" }`;

const CURL_EXAMPLE = `curl -X POST "https://your-server.example.com/api/chat" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -d '{
    "project_api_id": "YOUR_PROJECT_ID",
    "user_message": "Where is order 1042?",
    "session_id": "user-7"
  }'`;

const JAVASCRIPT_MODULES = "http, https, url, querystring, crypto, buffer, stream, util, events, path, zlib";
const PYTHON_MODULES =
  "json, re, math, datetime, time, uuid, hashlib, base64, urllib, http, typing, collections, itertools, functools, decimal, statistics, copy, string, html, xml, email, asyncio";

function Code({ children }: { children: ReactNode }) {
  return <code className="break-words rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>;
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it instead.");
    }
  };

  return (
    <div className="min-w-0 rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b py-1 pl-4 pr-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Button variant="ghost" size="sm" onClick={copy} aria-label={`Copy: ${label}`}>
          Copy
        </Button>
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={label}
        className="overflow-x-auto p-4 font-mono text-xs leading-relaxed"
      >
        {code}
      </pre>
    </div>
  );
}

function Topic({ id, children }: { id: (typeof TOPICS)[number]["id"]; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20 lg:scroll-mt-8">
      <Section title={TOPICS.find((topic) => topic.id === id)!.title}>
        <div className="space-y-3 text-sm leading-relaxed [&>p]:max-w-prose [&>ul]:max-w-prose [&>ul]:list-disc [&>ul]:space-y-1.5 [&>ul]:pl-5">
          {children}
        </div>
      </Section>
    </div>
  );
}

export default function Documentation() {
  return (
    <PageContainer title="Guide" description="How to build a project, write its tools, and call it from your own app.">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <nav aria-label="On this page" className="lg:sticky lg:top-8 lg:order-last lg:self-start">
          <p className="text-sm font-medium">On this page</p>
          <ul className="mt-1 text-sm">
            {TOPICS.map((topic) => (
              <li key={topic.id}>
                <a
                  href={`#${topic.id}`}
                  className="flex min-h-11 items-center text-muted-foreground hover:text-foreground hover:underline lg:min-h-7"
                >
                  {topic.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-10">
          <Topic id="basics">
            <p>
              A project is one assistant: a prompt, a model, and the tools it may use. A tool is one action the model
              can ask for, such as looking up an order. The API calls a tool a "node".
            </p>
            <p>
              The model chooses a tool from its name, description and inputs, so say in the description when it should
              be used. A tool name can contain letters, numbers and underscores.
            </p>
            <p>To try a project, open it and send a message in its chat. If a tool ran, the reply shows which one.</p>
          </Topic>

          <Topic id="javascript">
            <p>
              Define <Code>executeNode</Code>. It receives the inputs as an object, and what it returns is the result.
            </p>
            <CodeBlock label="JavaScript example, with the input order_id" code={JAVASCRIPT_EXAMPLE} />
            <p>
              <Code>fetch</Code> is available. <Code>require()</Code> can load only these Node.js modules:{" "}
              {JAVASCRIPT_MODULES}. Packages from npm, such as axios, cannot be loaded.
            </p>
          </Topic>

          <Topic id="python">
            <p>
              Define <Code>execute_node</Code>. It receives the inputs as a dictionary.
            </p>
            <CodeBlock label="Python example, with the inputs price and quantity" code={PYTHON_EXAMPLE} />
            <p>
              Code can import only these standard library modules: {PYTHON_MODULES}. Packages from pip, such as
              requests, cannot be imported. Use <Code>urllib.request</Code> to call a URL.
            </p>
          </Topic>

          <Topic id="http">
            <p>An HTTP tool sends one request and needs no code.</p>
            <CodeBlock label="HTTP example, with the inputs order_id and include" code={HTTP_EXAMPLE} />
            <ul>
              <li>
                <Code>{"{{field}}"}</Code> is replaced by the input with that name. Write it without spaces. It works in
                the URL, headers and body template, and values are inserted as text.
              </li>
              <li>
                <Code>{"{{env:VAR}}"}</Code> is replaced by an environment variable on the API server. Use it for
                addresses and keys, so they are not stored in the project. If the variable is not set, the request is
                not sent and the run fails.
              </li>
              <li>
                For GET, DELETE and HEAD, the body template becomes the query string and replaces any query string
                written in the URL. For other methods it is sent as JSON.
              </li>
              <li>If you leave the body template blank, all inputs are sent.</li>
              <li>
                A body field that is only a placeholder, such as <Code>{'"{{include}}"'}</Code>, is left out when that
                input is missing.
              </li>
            </ul>
          </Topic>

          <Topic id="runs">
            <ul>
              <li>
                A run counts as failed when the code throws an error, when it returns an object with{" "}
                <Code>success</Code> set to false, or when an HTTP tool gets an error status.
              </li>
              <li>By default, a run is stopped after about 30 seconds. The server can change this.</li>
              <li>
                By default, a run that fails with a timeout or network error is tried once more. Make tools that change
                data safe to run twice.
              </li>
            </ul>
          </Topic>

          <Topic id="modes">
            <p>Each project uses one of two modes. You choose it when you create or edit the project.</p>
            <ul>
              <li>
                <strong className="font-semibold">Classic</strong> runs at most one tool for each message. It ignores
                the approval setting, so every tool runs without asking.
              </li>
              <li>
                <strong className="font-semibold">Graph</strong> can run several tools, one step after another, before
                it replies. It also supports approvals, specialist agents and MCP servers. It needs a provider that uses
                the OpenAI Chat Completions format.
              </li>
            </ul>
            <p>
              In a Graph project, a tool marked as needing approval does not run until a person decides. The chat shows
              the tool and its values, with the buttons "Approve and run" and "Reject". If you reject it, the tool does
              not run and the model is told so.
            </p>
          </Topic>

          <Topic id="api">
            <p>
              Send each message to <Code>/api/chat</Code>. The project ID is the part after <Code>/projects/</Code> in
              the address of the project page.
            </p>
            <CodeBlock label="Send a message with curl" code={CURL_EXAMPLE} />
            <ul>
              <li>
                The reply text is in <Code>bot_response</Code>. If a tool ran, its name is in{" "}
                <Code>node_executed</Code> and its result in <Code>node_result</Code>.
              </li>
              <li>
                To continue the conversation, send the returned <Code>conversation_id</Code> with the next message.
              </li>
              <li>
                For a new conversation, send <Code>"force_new": true</Code> or your own <Code>session_id</Code> for each
                user. Without either, a Classic project continues its most recent conversation, whoever started it.
              </li>
              <li>
                Get a token by sending <Code>email</Code> and <Code>password</Code> to <Code>/api/auth/login</Code>. Use
                the <Code>access_token</Code> it returns. <Code>expires_in</Code> says how many seconds it lasts.
              </li>
              <li>
                The token gives full access to every project. Keep it on your own server and never put it in a web page
                or mobile app.
              </li>
              <li>
                In a Graph project, <Code>status</Code> can be <Code>awaiting_approval</Code>. Send{" "}
                <Code>{'{"approved": true}'}</Code> or <Code>{'{"approved": false}'}</Code> to{" "}
                <Code>/api/agent/runs/CONVERSATION_ID/resume</Code> to continue.
              </li>
            </ul>
          </Topic>
        </div>
      </div>
    </PageContainer>
  );
}
