import { IPluginContext } from '@tarojs/service'
import { createRequire } from 'module'

const getRawSource = () => {
  const req = typeof require !== 'undefined' ? require : createRequire(new Function('return import.meta.url')())
  return req('webpack-sources').RawSource
}

const getPlatformStyleExt = () => {
  const platform = process.env.TARO_PLATFORM
  switch (platform) {
    case 'weapp':
      return 'wxss'
    case 'alipay':
      return 'acss'
    case 'tt':
      return 'ttss'
    case 'swan':
      return 'css'
    case 'qq':
      return 'qss'
    case 'jd':
      return 'jxss'
    default:
      return 'wxss'
  }
}

// Find global style file by matching base name
const findGlobalStyleFile = (keys: string[]) => {
  return keys.find((key) => {
    const fileName = key.split('/').pop() || ''
    return /^[a-zA-Z0-9_\-]+\.(wxss|acss|css|ttss|qss|jxss)$/.test(fileName) &&
      fileName.startsWith('app.')
  })
}

// Check if a path refers to comp.json
const isCompJson = (key: string) => {
  return key === 'comp.json' || key.endsWith('/comp.json')
}

// Webpack implementation
const handleWebpack = (ctx: IPluginContext) => {
  ctx.modifyBuildAssets(({ assets }) => {
    const RawSource = getRawSource()
    const globalStyleFile = findGlobalStyleFile(Object.keys(assets))

    if (!globalStyleFile) {
      console.log('[plugin-isolation-style] No global app style file found.')
    }

    Object.keys(assets).forEach((key) => {
      if (isCompJson(key)) {
        try {
          const asset = assets[key]
          const sourceStr = asset.source().toString()
          const json = JSON.parse(sourceStr)

          json.styleIsolation = 'apply-shared'

          const newSource = JSON.stringify(json, null, 2)
          assets[key] = new RawSource(newSource)

          if (globalStyleFile) {
            const globalStyleBaseName = globalStyleFile.split('/').pop() || ''
            const targetExt = getPlatformStyleExt()
            const globalStyleTargetName = globalStyleBaseName.replace(/\.[a-zA-Z0-9]+$/, '.' + targetExt)

            // Try to find the component style file in the assets using possible extensions
            const possibleExtensions = [targetExt, 'css', 'wxss', 'acss', 'ttss']
            let compStyleKey = ''
            
            for (const pExt of possibleExtensions) {
              const testKey = key.substring(0, key.length - 5) + '.' + pExt
              if (assets[testKey]) {
                compStyleKey = testKey
                break
              }
            }
            
            if (!compStyleKey) {
              compStyleKey = key.substring(0, key.length - 5) + '.' + targetExt
            }

            const importStatement = `@import "/${globalStyleTargetName}";`
            let newStyleSource = importStatement

            if (assets[compStyleKey]) {
              const styleSourceStr = assets[compStyleKey].source().toString()
              if (!styleSourceStr.includes(importStatement)) {
                newStyleSource = `${importStatement}\n${styleSourceStr}`
              } else {
                newStyleSource = styleSourceStr
              }
            }

            assets[compStyleKey] = new RawSource(newStyleSource) as any
          }
        } catch (e) {
          console.error(`[plugin-isolation-style] Error modifying ${key}:`, e)
        }
      }
    })
  })
}

// Vite/Rollup implementation
const handleVite = (ctx: IPluginContext) => {
  if (typeof ctx.modifyViteConfig === 'function') {
    ctx.modifyViteConfig(({ viteConfig }) => {
      if (!viteConfig.plugins) {
        viteConfig.plugins = []
      }

      viteConfig.plugins.push({
        name: 'vite-plugin-isolation-style',
        generateBundle(options: any, bundle: any) {
          const globalStyleFile = findGlobalStyleFile(Object.keys(bundle))

          if (!globalStyleFile) {
            console.log('[plugin-isolation-style] No global app style file found.')
          }

          Object.keys(bundle).forEach((key) => {
            if (isCompJson(key)) {
              try {
                const asset = bundle[key]
                if (asset && asset.type === 'asset') {
                  const sourceStr = typeof asset.source === 'string'
                    ? asset.source
                    : asset.source.toString()
                  const json = JSON.parse(sourceStr)

                  json.styleIsolation = 'apply-shared'

                  asset.source = JSON.stringify(json, null, 2)

                  if (globalStyleFile) {
                    const globalStyleBaseName = globalStyleFile.split('/').pop() || ''
                    const targetExt = getPlatformStyleExt()
                    const globalStyleTargetName = globalStyleBaseName.replace(/\.[a-zA-Z0-9]+$/, '.' + targetExt)

                    // Try to find the component style file in the bundle using possible extensions
                    const possibleExtensions = [targetExt, 'css', 'wxss', 'acss', 'ttss']
                    let compStyleKey = ''
                    let styleAsset = null
                    
                    for (const pExt of possibleExtensions) {
                      const testKey = key.substring(0, key.length - 5) + '.' + pExt
                      if (bundle[testKey]) {
                        compStyleKey = testKey
                        styleAsset = bundle[testKey]
                        break
                      }
                    }
                    
                    if (!compStyleKey) {
                      compStyleKey = key.substring(0, key.length - 5) + '.' + targetExt
                    }

                    const importStatement = `@import "/${globalStyleTargetName}";`
                    let newStyleSource = importStatement

                    if (styleAsset && styleAsset.type === 'asset') {
                      const styleSourceStr = typeof styleAsset.source === 'string'
                        ? styleAsset.source
                        : styleAsset.source.toString()

                      if (!styleSourceStr.includes(importStatement)) {
                        newStyleSource = `${importStatement}\n${styleSourceStr}`
                      } else {
                        newStyleSource = styleSourceStr
                      }
                      styleAsset.source = newStyleSource
                    } else {
                      bundle[compStyleKey] = {
                        type: 'asset',
                        fileName: compStyleKey,
                        name: undefined,
                        needsCodeReference: false,
                        source: importStatement
                      } as any
                    }
                  }
                }
              } catch (e) {
                console.error(`[plugin-isolation-style] Error modifying ${key}:`, e)
              }
            }
          })
        }
      })
    })
  } else {
    console.warn('[plugin-isolation-style] Vite is not supported in this version of Taro.')
  }
}

export default (ctx: IPluginContext) => {
  const compiler = (ctx.initialConfig as any).compiler
  const isWebpack = !compiler ||
    (typeof compiler === 'string' && compiler.startsWith('webpack')) ||
    (typeof compiler === 'object' && compiler.type?.startsWith('webpack'))

  if (isWebpack) {
    handleWebpack(ctx)
  } else {
    handleVite(ctx)
  }
}
