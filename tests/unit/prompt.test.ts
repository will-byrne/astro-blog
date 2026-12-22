import { describe, expect, it } from 'vitest';
import { promptFor } from '../../src/lib/prompt';

describe('promptFor', () => {
  it.each([
    ['/', '~', 'ls -t'],
    ['/page2/', '~', 'ls -t | page 2'],
    ['/posts/site-colours/', '~/posts', 'cat site-colours.md'],
    ['/about/', '~', 'cat README.md'],
    ['/404', '~', 'cat 404.md'],
    ['/archives/', '~/posts', 'ls -la'],
    ['/categories/music/', '~/categories/music', 'ls'],
    ['/gallery/ai', '~/gallery/ai', 'ls'],
  ])('%s is %s$ %s', (path, cwd, command) => {
    expect(promptFor(path)).toEqual({ cwd, command });
  });
});
