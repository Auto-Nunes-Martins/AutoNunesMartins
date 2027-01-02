// Standalone component fixtures do not mount the application's root layout.
import { brand } from '../../src/lib/brand/config';
import { themeSheet } from '../../src/lib/brand/palette';

const node = document.createElement('style');
node.textContent = themeSheet(brand);
document.head.append(node);
document.documentElement.dataset.theme ||= 'light';
