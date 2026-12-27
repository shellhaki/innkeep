# Innkeep landing page

The visitor should be able to name the product, understand who runs the machines and see the cost of starting before leaving the page. The header, hero, steps, templates, questions, signup and footer share the rules below. The dashboard is outside this spec.

## Layout

Start with [Apple HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout) and [accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility). Keep a single reading order, clear labels and a visible next action. [Fluent layout](https://fluent2.microsoft.design/layout) informs grouping. [Atlassian spacing](https://atlassian.design/foundations/spacing) informs the use of one spacing scale.

Use a **4px unit** throughout. Allowed layout spaces in pixels are 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 104, 120, 128 and 144. Reserve 4–12 for related text and icons, 16–40 for local groups and 48+ for sections. Borders, type, optical alignment and illustration coordinates are independent of spacing.

Use the alignment principles of [Ant Design](https://ant.design/docs/spec/layout) and [Carbon](https://carbondesignsystem.com/elements/2x-grid/overview/) with [Material’s adaptive layout classes](https://developer.android.com/codelabs/adaptive-material-guidance). Breakpoints follow the space required for the actual copy and callouts.

| Viewport | Columns | Edge | Gap | Main section padding |
| --- | ---: | ---: | ---: | ---: |
| Up to 760px | 4 | 20px | 16px | 48px |
| 761–1000px | 8 | 32px | 16px | 64px |
| Above 1000px | 12 | 48px | 24px | 96px |

Center content up to 1160px. The walkthrough pairs three chapters with one sticky machine. Each physical key selects an app with a native radio input. Keep the machine between the template prompt and the selected description on compact screens. FAQ uses equal columns until compact. On compact screens move navigation to its own row, stack content and drop visual leaders while retaining machine details in the image description. On short desktops reduce hero spacing so the device stays visible.

## Type and contrast

Follow [Apple typography](https://developer.apple.com/design/human-interface-guidelines/typography) and [Fluent type roles](https://fluent2.microsoft.design/typography). Use locally hosted Geist Variable with a sans-serif fallback. Set type in rem with a 16px default. Use 13 for captions, 14 for labels, 16 for body, 16–18 for introductory text, 18–20 for subheads, 36–56 for section titles and 28–88 for the fluid headline. Body line height is 1.5–1.6 and display line height is 1.02–1.08. Use weight 400 for reading and 500–580 for hierarchy.

Use #0A0A0B for the canvas, #FAFAFA for primary text, #B6B5B5 for supporting copy and #FFAB76 for focus and section labels. Keep normal text at 4.5:1 or better. Place diagram labels on dark backings. Limit the warm light effect to the hero and signup artwork. Use the [white lockup](apps/web/public/innkeep.svg) in the header and footer and the [framed symbol](apps/web/public/favicon.svg) in the tab. See [logo usage](.hstack/ui/logo/USAGE.md).

## Interaction and review

Use 44px minimum targets for standalone controls, 52px primary actions and visible focus rings. Use native links and disclosures. Preserve keyboard access, forced colors and reduced-motion comfort. All information and controls must work with scripts disabled. Check 320px through wide desktop, enlarged text, image decoding, anchor destinations, keyboard operation and contrast after changes. Keep the signup conditions next to the offer and identify the Boxd handoff.

The [credit terms](https://boxd.sh/) and [usage pricing](https://boxd.sh/pricing) belong to Boxd. Recheck them before release. Brand assets come from [Boxd](https://boxd.sh/favicon.svg), [n8n via Simple Icons](https://cdn.simpleicons.org/n8n), [Uptime Kuma](https://github.com/louislam/uptime-kuma/blob/master/public/icon.svg) and [Memos](https://github.com/usememos/memos/blob/main/web/public/logo.webp). Geist is distributed under its [font license](apps/web/public/geist-license.txt).

## Motion

Anchor links use native smooth scrolling. Leave touch, wheel and keyboard input under browser control. Separate the three rendered machine plates once at startup and bring in their callouts as they settle. Navigation, buttons and disclosures respond to user input. On browsers with scroll timelines, a thin progress line tracks the document and sections settle over the first 16% of their passage through the viewport. Section text retains full contrast throughout. Reduced motion keeps immediate navigation, a fully assembled machine, static sections and visible control states. The static export retains a small module for optional graphics.

## Device budgets

Use Three.js to rotate and position the interactive console itself as the reader moves through the three steps. CSS projects the machine into the page and preserves the real controls. The second chassis shows how upgrades use a temporary copy. This is a preview with no provisioning side effects.

Load Three.js only when the walkthrough enters view. Update its transform on scroll and resize. Stop when the section leaves view or the document is hidden. Skip canvas, WebGL and idle render loops. The compressed module budget is 100 KB including deferred code.

Use a single compact hero and a stationary console at widths up to 1000px, without a fine hovering pointer, with reduced motion, with data saver or slower networks, or on devices reporting at most four logical cores or 4 GB of memory. Keep the keys working without scripts. Recheck with the browser network panel after each graphics change. A capability check cannot measure device temperature.

## Dashboard

Use a graphite workspace with Geist labels and monospace metrics, versions and timestamps. Copper connects the rack lighting, active navigation and upgrade affordance to the physical machine on the landing page. Distinguish active and sleeping machines by text, indicator and chassis lighting. Keep sample data labeled. Use the same 4px spacing unit throughout.

Use a compact horizontal header and a dismissible menu at 900px and below. Show services and activity side by side above 1050px. At 700px and below, keep name, status and detail access visible and move plots and versions to detail pages. Preserve both map and list views when filtering. In the map, show up to three machines at once and page through the rest.

The machine illustration uses one local WebP shared across every instance. A separate SVG circuit links the machines. Limit the signal animation to one pass on fine-pointer devices with motion enabled. Keep the map usable by keyboard. Charts accept arrow keys to inspect samples. Preserve the existing sandbox safeguards, including exact-name deletion and a separate checkpoint warning before approval.

### References

- [Scrolltide](https://www.scrolltide.co/) informed the depth and scroll treatment. The [shader gallery](https://www.scrolltide.co/shaders) suggested layered lighting, implemented with a static background and a short SVG signal to avoid continuous GPU work.
- [Scrolltide UI](https://www.scrolltide.co/ui) inspired the map and list switch. [Components](https://www.scrolltide.co/components) informed one-shot feedback and preview transitions.
- [Navbar Gallery](https://www.navbar.gallery/) informed the collapsible top navigation. [Footer Design](https://www.footer.design/) informed the small utility footer.
- [Refero Styles](https://styles.refero.design/) informed role-based typography and the shared dashboard palette. [Lucide](https://lucide.dev/) provides the interface icons.
