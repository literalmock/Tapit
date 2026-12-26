import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Tapit',
    // activeTab: we can only touch a page after the user clicks the icon or uses the shortcut.
    permissions: ['activeTab', 'scripting', 'storage'],
    host_permissions: ['https://api.groq.com/*'],
    action: { default_title: 'Tapit: fill this form' },
    commands: {
      _execute_action: { suggested_key: { default: 'Alt+Shift+F' } },
    },
  },
});
