// An error that is safe to show to a customer. Anything else becomes a generic 500.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class InsufficientFunds extends Error {
  constructor() {
    super('Insufficient balance');
    this.name = 'InsufficientFunds';
  }
}
