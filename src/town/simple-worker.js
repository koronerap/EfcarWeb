// Makes the simple models beside the game, so that nobody has to wait for them.
import { simplify } from './simple.js';

onmessage = async ({ data: { id, ...model } }) => {
  const { index, levels } = await simplify(model);
  postMessage({ id, index, levels }, [index.buffer]);
};
