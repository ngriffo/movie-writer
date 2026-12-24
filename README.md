# Movie Writer

By [Nicholas Griffo](https://nicholasgriffo.com)

[Try Movie Writer in your browser](https://movie-writer.vercel.app/)

Write a screenplay, plan the shoot in Movie Maker, and practice lines in Movie Actor. The website and the Mac app are the same program. Your scripts stay on your computer.

## Install

1. [Download Movie Writer for Mac](https://github.com/ngriffo/movie-writer/releases/latest).
2. Open the disk image, drag **Movie Writer** to **Applications**, then double-click it there.

**Why macOS may ask for approval.** I distribute Movie Writer without an Apple Developer ID certificate. The current build uses an ad-hoc signature and hasn’t been notarized by Apple, so macOS may say it can’t verify the developer.

If you downloaded Movie Writer from this repository and trust the release, dismiss the verification alert and go to **System Settings → Privacy & Security**. Under **Security**, click **Open Anyway** for Movie Writer, then confirm **Open**. macOS remembers your approval for this copy. [Apple’s guide to opening downloaded apps](https://support.apple.com/en-us/102445)

Version 1.3.7 introduces Sparkle. Movie Writer checks for updates automatically and downloads signed updates in the background. Choose **Movie Writer → Check for Updates…** for an immediate in-app check. Toggle **Automatic Updates** in the same menu. Install 1.3.7 once to switch from the older GitHub download flow.

The first launch opens a one-page Quick Start with screenplay elements, keyboard controls, and file commands. Reopen it from **Help → Quick Start**. On later launches, the Library opens with your last script selected. Press Return to open it, choose **New Script**, or import a file.

## Write and compare scene takes

Choose **Tools → Scene takes…** from a scene to try a rewrite, compare takes or recover a line. On Mac, **File → Save** writes a portable Movie Writer project containing your active script, alternate takes and other draft data. Use the File menu's PDF, Fountain or Final Draft export for a reader copy of the active screenplay.

Use the appearance control in the toolbar for light, dark, or light paper on a black desk. The writing zoom beside the page counter offers Fit and 50–200%. Command-plus and Command-minus change the size on screen.

## Arrange your editor

Drag the edge of the scene list to resize it, or put it on the right or let it float. Open the settings button in the toolbar to arrange panels, customize the toolbar, or save a layout.

Choose **Writing colors** in Workspace Settings for a black desk with white or warm off-white pages, or set custom desk, paper, ink and cursor colors. Save these colors with a named layout. The settings affect the writing view and proof on screen. Printed pages use the document formatting.

## Build

On an Apple Silicon Mac with Xcode Command Line Tools and a macOS SDK supporting ScreenCaptureKit’s 14.4 APIs, run the following commands.

```sh
./mac/build.sh
open "dist/MOVIE WRITER.app"
```
