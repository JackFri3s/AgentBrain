/** A failure with a stable signature, so repeats of the same problem can be recognised. */
export class AgentFailure extends Error {
  readonly signature: string;

  constructor(signature: string, message: string) {
    super(message);
    this.signature = signature;
  }
}
