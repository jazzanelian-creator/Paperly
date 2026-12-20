// An Error that also carries an HTTP status code (400, 404, 409, ...).
// Route handlers throw it, and the error handler in server.js turns it into a JSON response.
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details; // optional extra information, e.g. a list of validation errors
  }
}

module.exports = HttpError;
