import { mountSearchBlock } from './core/runtime.js';

export default async function decorate(block) {
  await mountSearchBlock(block);
}
