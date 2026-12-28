# Innkeep landing page

The visitor should be able to name the product, understand who runs the machines and see the cost of starting before leaving the page. The header, hero, steps, templates, questions, signup and footer share the rules below. The [workspace](#workspace) follows its own layout with the same tokens.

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

## Workspace

The workspace lives at `/machines` and shares the landing page's canvas, ink, ember, pill buttons and chassis metal. A person creates a Boxd machine, opens it and manages the services on it. Every address says where they are.

| Path | Shows |
| --- | --- |
| `/machines` | Every machine. Create one here. |
| `/machines/:machine/services` | The services on that machine. Add, start, stop, open or remove them. `/new` opens the installer. |
| `/machines/:machine/services/:service` | Usage, version and removal for one service. |
| `/machines/:machine/usage`, `/activity`, `/settings` | The rest of that machine. |
| `/activity`, `/settings` | Workspace history and the Boxd account. |

Opening a machine replaces the workspace navigation with the machine's own. Never list services outside their machine, except in search and activity.

Draw a machine as the landing page's console. The chassis holds an ember display with live readings and a key for each service. Use the same keys to choose an app or agent in the [picker](apps/web/app/machines/picker.tsx). Keys sit on a shelf at the left, and an ember display at the right shows the choice with its facts. Compact screens stack the two. A check marks apps tested on Innkeep. Keep metal, scan lines and glow on the machine. Service rows, charts and settings use flat #151516 surfaces.

A lit ember lamp means running, a grey lamp means asleep, stopped or empty, and red means failed. Always pair the lamp with text. Ember also marks focus, the current page, charts and available updates. Use one white button per view for the next step. Use Geist for text and the system mono face for the display, engraving, axes and times.

Offer only the sizes and regions in the [Boxd limits](https://docs.boxd.sh/guides/resources.md). Delete a machine only when it is empty and after its name is typed. Keep the sandbox label visible.

At 860px and below the sidebar becomes a header with tabs. At 600px and below hide the machine render and stack each service row. Keep charts keyboard accessible, pause updates in hidden tabs and respect reduced motion.

Show every wait as work in progress. The machine display runs a moving trace while it connects, and names the current setup step with a segmented bar. Other jobs use the panel above the page. A machine that is asleep, deleted or silent says so and stays still. Buttons keep their place, show a spinner and name the action while a change is sent. Never leave a bare "Loading" or "Waiting" line.

Forms check a name when the person leaves the field or submits, then move focus to the problem. Show a refusal inside the form that caused it. Settings and service details use titled groups of rows, with the label and hint on the left and one value or action on the right. Destructive rows sit last in their own outlined group. Use the workspace's own menu for the machine switcher, never a native select.

## Admin

The page at `/admin` uses the workspace's tokens. One wide chassis carries the totals on its ember display, with one blade for each real machine below it. Everything else sits on flat surfaces. Say plainly when a reading is missing, partial or old. Never fill an empty chart with sample data.
