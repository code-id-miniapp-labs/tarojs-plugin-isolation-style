# taro-plugin-isolation-style

A Taro plugin to automatically resolve style loss issues in compiler-generated isolation components (`<comp />`) that are created when component nesting depth exceeds the `baseLevel` threshold.

## The Problem

In Taro, when your component nesting exceeds the configured `baseLevel` (default is 16 for WeChat Mini Programs), Taro compiles deep components into dynamic templates and isolation components (`comp`). 

Because these isolation components are compiled with default mini-program component properties, they run in standard Shadow DOM style isolation. This causes two main issues:
1. **Global Styles Loss**: The `<comp />` components do not inherit global styles from `app.wxss` / `app.acss` / etc.
2. **Local Styles Loss**: Since style isolation is active, custom styles from parent files aren't applied correctly inside these components.

## Solution

This plugin hooks into Taro's build assets lifecycle (supporting both Webpack and Vite compilers) to post-process the generated files:
1. **Modifies Style Isolation**: It automatically updates the isolation settings in the component config (`comp.json` / `* /comp.json`) to `apply-shared` so that the component can receive global styles.
2. **Injects Global Styles Reference**: It injects an `@import "/app.wxss"` (or the corresponding platform extension like `.acss`, `.ttss`, etc.) at the top of the component's style sheet file to ensure styles are imported properly.

## Features

- **Cross-Compiler Support**: Works seamlessly with Webpack 4/5 and Vite.
- **Cross-Platform Support**: Automatically detects the platform and handles style formats for:
  - WeChat Mini Program (`wxss` / `weapp`)
  - Alipay Mini Program (`acss` / `alipay`)
  - ByteDance/Douyin Mini Program (`ttss` / `tt`)
  - Baidu Smart Program (`css` / `swan`)
  - QQ Mini Program (`qss` / `qq`)
  - JD Mini Program (`jxss` / `jd`)

## Installation

```bash
# Using npm
npm install taro-plugin-isolation-style --save-dev

# Using yarn
yarn add taro-plugin-isolation-style --dev

# Using pnpm
pnpm add taro-plugin-isolation-style -D
```

## Usage

Add the plugin to your Taro project's configuration file (`config/index.js` or `config/index.ts`):

```javascript
// config/index.js or config/index.ts
const config = {
  // ... other configurations
  plugins: [
    'taro-plugin-isolation-style'
  ]
}

module.exports = config
```

Or if you are using TypeScript:

```typescript
import { UserConfig } from '@tarojs/cli'

const config: UserConfig = {
  // ... other configurations
  plugins: [
    'taro-plugin-isolation-style'
  ]
}

export default config
```

No additional configuration is required! The plugin will auto-detect the platform compiler and run during development or build mode.

## How it Works

During the bundle/asset generation phase of the Taro compiler:
1. It identifies all `comp.json` assets generated for deep components.
2. It parses and modifies the `styleIsolation` property to `"apply-shared"`.
3. It finds the matching style asset (e.g. `comp.wxss`) and prepends `@import "/app.wxss";` (or the equivalent matching global stylesheet name and extension for the active platform target).

## Tradeoffs & Considerations

Before using this plugin, keep the following behaviors in mind:

1. **Style Bleeding**: By shifting `styleIsolation` from `"isolated"` (default) to `"apply-shared"`, global styles (defined in `app.wxss` / `app.css`) will now affect elements inside the compiler-generated `<comp />` components. While this is almost always the desired behavior (so that styling doesn't break at deep levels), ensure your global selectors are clean to avoid unexpected styling side effects inside nested structures.
2. **Page Styles Inheritance**: Under `"apply-shared"`, the page's styling will bleed into the component, but the component's own style sheets still do not affect the outer page.
3. **Performance Overhead**: Prepending `@import "/app.wxss";` inside every generated `comp.wxss` file triggers a styles import lookup by the mini-program engine for each isolation component. While this does not duplicate the file size of the CSS on disk, an excessively large global stylesheet could have minor rendering performance implications on very low-end devices when components are nested extremely deeply.

## License

[ISC](LICENSE)

