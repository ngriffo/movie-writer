# Movie Writer

Movie Writer is a screenwriting app for Apple Silicon Macs running macOS 13 or later. It uses AppKit and WebKit. Write and paginate a screenplay, navigate by room, organize scenes on the board, annotate lines, run a table read, and export Fountain, FDX, or PDF.

![Movie Writer on macOS with the Star Wars title page beside a populated scene navigator, including the Rebel blockade runner, Tatooine, and the Imperial Star Destroyer](docs/images/movie-writer-editor.png)

*Star Wars: A New Hope* (1977), written by George Lucas. Movie Writer indexed 478 scene headings in this import. Select a heading in the navigator to jump to that scene. [Screenplay transcription](https://thechristianjedi.com/a-new-hope-script/)

## Install

1. Download the Apple Silicon disk image from the [official GitHub release](https://github.com/ngriffo/movie-writer/releases/latest).
2. Open the disk image, drag **Movie Writer** to **Applications**, then double-click it there.

**Why macOS may ask for approval.** I distribute Movie Writer without an Apple Developer ID certificate. The current build uses an ad-hoc signature and hasn’t been notarized by Apple, so macOS may say it can’t verify the developer.

If you downloaded Movie Writer from this repository and trust the release, dismiss the verification alert and go to **System Settings → Privacy & Security**. Under **Security**, click **Open Anyway** for Movie Writer, then confirm **Open**. macOS remembers your approval for this copy. [Apple’s guide to opening downloaded apps](https://support.apple.com/en-us/102445)

From version 1.2 onward, choose **Movie Writer → Check for Updates…** to check GitHub for a newer stable version and download its installer.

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
