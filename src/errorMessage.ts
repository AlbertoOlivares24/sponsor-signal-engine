export function errorMessage(error: unknown): string {
  if (error instanceof AggregateError && !error.message) {
    const nested = error.errors.map(singleErrorMessage).filter(Boolean);
    if (nested.length) {
      return nested.join("; ");
    }
  }

  if (error instanceof Error) {
    return singleErrorMessage(error) || error.name || "Unknown error";
  }

  return String(error);
}

function singleErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  const code = errorCode(error);
  if (!error.message) {
    return code || "";
  }

  return code ? `${code}: ${error.message}` : error.message;
}

function errorCode(error: Error): string | undefined {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}
