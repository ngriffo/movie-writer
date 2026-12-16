# Movie Writer

[Download version 1.3.7 for Mac (Apple silicon)](https://github.com/ngriffo/movie-writer/releases/download/v1.3.7/MovieWriter-1.3.7-AppleSilicon.dmg)

Movie Writer is a screenwriting app for Apple Silicon Macs running macOS 13 or later. It uses AppKit and WebKit. Write and paginate a screenplay, navigate by room, organize scenes on the board, annotate lines, run a table read, and export Fountain, FDX, or PDF.

![The Insights dashboard with the scene-length timeline, dialogue share and character presence across the full draft](docs/images/insights.png)

**Insights.** Open a script and click **Insights** next to the page-view controls, click the script stats at the bottom of the sidebar, or press **⌘⇧I**. Use **Go to scene** to return to a heading or open **Scene Board** or **Table Read** directly from Insights. The upper chart shows how long each scene runs on the page. The rows below show where Luke, Han, Threepio and the other characters appear throughout the draft.

![Movie Writer’s scene board showing the opening scenes of Star Wars as cards with locations, characters and page numbers](docs/images/board.png)

**Scene Board.** Scan the full draft by location and cast. Double-click a card to jump straight into that scene.

![Detail of the writing window with scene 94 selected in the navigator and Ben and Han’s dialogue on the screenplay page](docs/images/dialogue-detail.png)

**Writing view.** Scene 94 is selected in the navigator. The surrounding entries show where the Millennium Falcon cockpit scene sits in the sequence.

All three views use the same import of George Lucas’s *Star Wars: A New Hope* (1977). Movie Writer indexed 478 scene headings in this transcription. [Full-window title page and navigator](docs/images/movie-writer-editor.png) · [Screenplay source](https://thechristianjedi.com/a-new-hope-script/)

## Install

1. [Download Movie Writer for Mac](https://github.com/ngriffo/movie-writer/releases/download/v1.3.7/MovieWriter-1.3.7-AppleSilicon.dmg).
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
