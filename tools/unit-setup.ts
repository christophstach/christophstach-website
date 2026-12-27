// A unit test that wants an answer from the network brings one of its own.
globalThis.fetch = async () => {
  throw new Error("A unit test can't use the network.");
};
