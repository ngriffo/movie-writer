# Movie Writer

[Try Movie Writer in your browser](https://movie-writer.vercel.app/) · [Watch the walkthrough](https://movie-writer.vercel.app/watch)

Write a screenplay, open the graph icon for Insights, or use the Scene Board to jump between locations. The browser edition saves drafts in the current browser. The Mac installation information below applies to the earlier desktop release.

## Install

1. [Download Movie Writer for Mac](https://github.com/ngriffo/movie-writer/releases/download/v1.3.8/MovieWriter-1.3.8-AppleSilicon.dmg).
2. Open the disk image, drag **Movie Writer** to **Applications**, then double-click it there.

**Why macOS may ask for approval.** I distribute Movie Writer without an Apple Developer ID certificate. The current build uses an ad-hoc signature and hasn’t been notarized by Apple, so macOS may say it can’t verify the developer.

If you downloaded Movie Writer from this repository and trust the release, dismiss the verification alert and go to **System Settings → Privacy & Security**. Under **Security**, click **Open Anyway** for Movie Writer, then confirm **Open**. macOS remembers your approval for this copy. [Apple’s guide to opening downloaded apps](https://support.apple.com/en-us/102445)

Version 1.3.7 introduces Sparkle. Movie Writer checks for updates automatically and downloads signed updates in the background. Choose **Movie Writer → Check for Updates…** for an immediate in-app check. Toggle **Automatic Updates** in the same menu. Install 1.3.7 once to switch from the older GitHub download flow.

The first launch opens a one-page Quick Start with screenplay elements, keyboard controls, and file commands. Reopen it from **Help → Quick Start**. On later launches, the Library opens with your last script selected. Press Return to open it, choose **New Script**, or import a file.

## Write and compare scene takes

Choose **Tools → Scene takes…** from a scene to try a rewrite, compare takes or recover a line. On Mac, **File → Save** writes a portable Movie Writer project containing your active script, alternate takes and other draft data. Use the File menu's PDF, Fountain or Final Draft export for a reader copy of the active screenplay.

Use the appearance control in the toolbar for light, dark, or light paper on a black desk. The writing zoom beside the page counter offers Fit and 50–200%. Command-plus and Command-minus change the size on screen.

## Arrange your editor

Movie Writer 1.3 adds a resizable scene navigator, movable writing tools, detachable Mac windows and named workspace layouts. Drag the navigator edge to resize it. Open View → Workspace Settings to arrange panels, customize toolbar actions and sidebar tabs, or save a layout.

Choose **Writing colors** in Workspace Settings for a black desk with white or warm off-white pages, or set custom desk, paper, ink and cursor colors. Save these colors with a named layout. The settings affect the writing view and proof on screen. Printed pages use the document formatting.

## Upgrading from 1.1

Version 1.2 uses its own library in Application Support. Starting with 1.2.1, open a Classic .moviewriter document to import a library copy with its formatted title page and illustrations. You can also import Fade In, Final Draft, and Fountain files. The Classic source is available in the Classic directory.

## Build

On an Apple Silicon Mac with Xcode Command Line Tools and a macOS SDK supporting ScreenCaptureKit’s 14.4 APIs, run the following commands.

```sh
./mac/build.sh
open "dist/MOVIE WRITER.app"
```
