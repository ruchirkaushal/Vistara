// Every error the API sends looks like:
//   { "error": { "code": "seat_taken", "message": "Row C seat 12 was just taken.", "field": "seats" } }
class ApiError extends Error {
  status: number;
  code: string;
  field?: string;
  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

const badRequest = (message: string, field?: string, code = "invalid_input") => new ApiError(400, code, message, field);
const unauthorized = (message = "Please log in first.") => new ApiError(401, "not_logged_in", message);
const forbidden = (message = "You are not allowed to do that.") => new ApiError(403, "forbidden", message);
const notFound = (message = "Not found.") => new ApiError(404, "not_found", message);
const conflict = (message: string, code = "conflict", field?: string) => new ApiError(409, code, message, field);

function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, field: err.field } });
  }
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { code: "bad_json", message: "The request body is not valid JSON." } });
  }
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: { code: "too_large", message: "The request is too large." } });
  }
  console.error("[error]", req.method, req.originalUrl, err);
  res.status(500).json({ error: { code: "server_error", message: "Something went wrong on our side. Please try again." } });
}

export { ApiError, badRequest, unauthorized, forbidden, notFound, conflict, errorHandler };
