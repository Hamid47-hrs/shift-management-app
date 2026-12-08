import { AsyncLocalStorage } from "node:async_hooks";

type TestRequest = {
  cookies: Map<string, { value: string }>;
  invalidatedPaths: string[];
};

const requests = new AsyncLocalStorage<TestRequest>();

export function withRequest<T>(run: (request: TestRequest) => Promise<T>) {
  const request: TestRequest = { cookies: new Map(), invalidatedPaths: [] };
  return requests.run(request, () => run(request));
}

function activeRequest() {
  const request = requests.getStore();
  if (!request) throw new Error("Call the server entry point inside withRequest().");
  return request;
}

// The integration runner supplies these two Next.js adapters. Authentication,
// session storage, queries, and writes all execute the application code.
export async function cookies() {
  const jar = activeRequest().cookies;
  return {
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      void options;
      return jar.set(name, { value });
    },
    delete: (name: string) => jar.delete(name),
  };
}

export function revalidatePath(path: string) {
  activeRequest().invalidatedPaths.push(path);
}
