# Movie Writer

Movie Writer is a native macOS screenplay editor for Apple Silicon. Open a recent script, jump between rooms in the scene navigator, edit dialogue and title pages, and review the printed pages before exporting a PDF.

## Install

Download the Movie Writer disk image from the repository’s Releases tab. Open the image and drag Movie Writer into Applications. Version 1.1, build 33 is ad-hoc signed and has not been notarized by Apple.

## Build

On an Apple Silicon Mac with the Xcode Command Line Tools and a macOS SDK supporting ScreenCaptureKit's macOS 14.4 APIs, run:

```sh
./build.sh
open "build/Movie Writer.app"
```

The app stores working copies and revision-specific page layouts under the current user’s Application Support folder. The bundled starter screenplay is *The Quiet Hours*. Font license notices are in the Notices directory.
