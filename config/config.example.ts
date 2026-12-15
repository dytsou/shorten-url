/**
 * URL Shortener Configuration Example
 *
 * Copy this file to config.ts and modify the values according to your setup.
 * This file should be committed to your repository as a template.
 * The actual config.ts file should be added to .gitignore to keep your secrets safe.
 */

import type { ConfigOverrides } from '../src/lib/shared/types.ts'

interface SecurityConfig {
  rate_limit: number
  validate_urls: boolean
  block_suspicious_domains: boolean
  blocked_domains: string[]
}

interface AnalyticsConfig {
  enable_tracking: boolean
  ga_tracking_id: string
  analytics_endpoint: string
}

export interface ExampleConfig extends ConfigOverrides {
  security: SecurityConfig
  analytics: AnalyticsConfig
}

const config: ExampleConfig = {
  // Frontend Configuration
  frontend: {
    // Path that serves the product UI. Main and local previews use the root;
    // production can mount it at /shorten while leaving APIs at the root.
    homePath: '/',

    // Leave empty when the Worker serves the React UI. Set this only for
    // separately hosted legacy error/interstitial pages.
    url: '',

    // Public Worker origin used by frontend/index.html for shortening and
    // protected settings APIs when the frontend is hosted separately. Keep it in
    // sync with the HTML meta tag or VITE_WORKER_ORIGIN; leave empty when the
    // Worker serves the page.
    workerOrigin: '',

    // Domain displayed in the custom slug input prefix
    // If null, will use the current domain automatically
    // Example: "short.ly" or "yourdomain.com"
    displayDomain: null,

    // Default theme for the frontend
    theme: '', // Use empty string for default theme, or "theme/urlcool" for urlcool theme
  },

  // Worker Configuration
  worker: {
    // Control the HTTP referrer header
    // Set to "on" to create anonymous links that hide the HTTP Referer header
    no_ref: 'off',

    // Allow Cross-origin resource sharing for API requests
    cors: 'on',

    // If true, the same long URL will be shortened into the same short URL
    unique_link: true,

    // Allow users to customize the short URL
    custom_link: true,

    // Google Safe Browsing API Key for URL safety check before redirect
    // Get your API key from: https://developers.google.com/safe-browsing/v4/get-started
    // Leave empty to disable safety checking
    safe_browsing_api_key: '',

    // Maximum length for custom slugs
    max_custom_slug_length: 50,

    // Minimum length for generated random keys
    min_random_key_length: 6,

    // Characters used for random key generation (removed confusing characters)
    random_chars: 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678',

    // Reserved slugs that cannot be used as custom URLs
    reserved_slugs: [
      'api',
      'admin',
      'www',
      'mail',
      'ftp',
      'localhost',
      'password',
      'help',
      'support',
      'contact',
      'about',
      'settings',
    ],
  },

  // KV Storage Configuration (Cloudflare Workers)
  storage: {
    // KV namespace binding name (must match cloudflare.config.ts)
    binding_name: 'LINKS',
  },

  // Flagship Configuration (optional until the binding and secrets are provisioned)
  flagship: {
    // Binding name. The Worker expects the official `env.FLAGS` binding.
    binding_name: 'FLAGS',
    // Set FLAGSHIP_APP_ID so cloudflare.config.ts binds FLAGS; do not put credentials here.
    app_id: '',
    // Worker secrets/variables used only by protected settings management:
    // CLOUDFLARE_ACCOUNT_ID, FLAGSHIP_APP_ID, FLAGSHIP_API_TOKEN,
    // PATTERN_SECRET.
  },

  // Security Configuration
  security: {
    // Rate limiting (requests per minute per IP)
    rate_limit: 10,

    // Enable URL validation
    validate_urls: true,

    // Block suspicious domains
    block_suspicious_domains: true,

    // List of blocked domains (exact matches)
    // Add domains you want to block from being shortened
    blocked_domains: [
      // "bit.ly",
      // "tinyurl.com",
      // "t.co"
    ],
  },

  // Analytics Configuration (optional)
  analytics: {
    // Enable click tracking
    enable_tracking: false,

    // Google Analytics tracking ID (GA4)
    // Example: "G-XXXXXXXXXX"
    ga_tracking_id: '',

    // Custom analytics endpoint for tracking clicks
    analytics_endpoint: '',
  },
}

export default config
