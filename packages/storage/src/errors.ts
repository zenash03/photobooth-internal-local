export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageValidationError";
  }
}

export class StorageNotFoundError extends Error {
  constructor(message = "Object not found") {
    super(message);
    this.name = "StorageNotFoundError";
  }
}

export class StorageOperationError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = "StorageOperationError";
  }
}
