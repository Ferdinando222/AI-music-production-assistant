{
 "patcher": {
  "fileversion": 1,
  "appversion": {
   "major": 9,
   "minor": 1,
   "revision": 4,
   "architecture": "x64",
   "modernui": 1
  },
  "classnamespace": "box",
  "rect": [
   100.0,
   100.0,
   900.0,
   560.0
  ],
  "bglocked": 0,
  "openinpresentation": 1,
  "default_fontsize": 10.0,
  "default_fontface": 0,
  "default_fontname": "Arial",
  "gridonopen": 1,
  "gridsize": [
   8.0,
   8.0
  ],
  "gridsnaponopen": 1,
  "objectsnaponopen": 1,
  "statusbarvisible": 2,
  "toolbarvisible": 1,
  "boxanimatetime": 200,
  "enablehscroll": 1,
  "enablevscroll": 1,
  "description": "",
  "digest": "",
  "tags": "",
  "style": "",
  "subpatcher_template": "",
  "assistshowspatchername": 0,
  "boxes": [
   {
    "box": {
     "id": "obj-plugin",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 2,
     "patching_rect": [
      20.0,
      420.0,
      60.0,
      22.0
     ],
     "outlettype": [
      "signal",
      "signal"
     ],
     "text": "plugin~"
    }
   },
   {
    "box": {
     "id": "obj-plugout",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 2,
     "patching_rect": [
      20.0,
      470.0,
      60.0,
      22.0
     ],
     "outlettype": [
      "signal",
      "signal"
     ],
     "text": "plugout~"
    }
   },
   {
    "box": {
     "id": "obj-title",
     "maxclass": "comment",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      300.0,
      20.0,
      200.0,
      20.0
     ],
     "text": "Producer Assistant",
     "fontface": 1,
     "fontsize": 12.0,
     "presentation": 1,
     "presentation_rect": [
      8.0,
      6.0,
      204.0,
      20.0
     ]
    }
   },
   {
    "box": {
     "id": "obj-open",
     "maxclass": "message",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      300.0,
      60.0,
      140.0,
      24.0
     ],
     "outlettype": [
      ""
     ],
     "text": "Apri assistente",
     "bgcolor": [
      1.0,
      0.624,
      0.18,
      1.0
     ],
     "textcolor": [
      0.114,
      0.114,
      0.114,
      1.0
     ],
     "fontface": 1,
     "fontsize": 11.0,
     "textjustification": 1,
     "presentation": 1,
     "presentation_rect": [
      8.0,
      30.0,
      204.0,
      26.0
     ]
    }
   },
   {
    "box": {
     "id": "obj-browser",
     "maxclass": "message",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      460.0,
      60.0,
      140.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "Open in Browser",
     "textjustification": 1,
     "presentation": 1,
     "presentation_rect": [
      8.0,
      62.0,
      204.0,
      22.0
     ]
    }
   },
   {
    "box": {
     "id": "obj-status",
     "maxclass": "comment",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      300.0,
      300.0,
      200.0,
      40.0
     ],
     "text": "Starting...",
     "fontsize": 10.0,
     "presentation": 1,
     "presentation_rect": [
      8.0,
      92.0,
      204.0,
      70.0
     ]
    }
   },
   {
    "box": {
     "id": "obj-tb1",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 2,
     "patching_rect": [
      300.0,
      100.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "bang",
      "bang"
     ],
     "text": "t b b"
    }
   },
   {
    "box": {
     "id": "obj-sopened",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      360.0,
      130.0,
      100.0,
      22.0
     ],
     "text": "s ---pa_opened"
    }
   },
   {
    "box": {
     "id": "obj-openmsg",
     "maxclass": "message",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      300.0,
      130.0,
      40.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "open"
    }
   },
   {
    "box": {
     "id": "obj-pcontrol",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      300.0,
      160.0,
      60.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "pcontrol"
    }
   },
   {
    "box": {
     "id": "obj-window",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      300.0,
      190.0,
      140.0,
      22.0
     ],
     "text": "p Producer-Assistant",
     "patcher": {
      "fileversion": 1,
      "appversion": {
       "major": 9,
       "minor": 1,
       "revision": 4,
       "architecture": "x64",
       "modernui": 1
      },
      "classnamespace": "box",
      "rect": [
       80.0,
       80.0,
       560.0,
       720.0
      ],
      "bglocked": 0,
      "openinpresentation": 1,
      "default_fontsize": 10.0,
      "default_fontface": 0,
      "default_fontname": "Arial",
      "gridonopen": 1,
      "gridsize": [
       8.0,
       8.0
      ],
      "gridsnaponopen": 1,
      "objectsnaponopen": 1,
      "statusbarvisible": 0,
      "toolbarvisible": 0,
      "boxanimatetime": 200,
      "enablehscroll": 0,
      "enablevscroll": 0,
      "description": "",
      "digest": "",
      "tags": "",
      "style": "",
      "subpatcher_template": "",
      "assistshowspatchername": 0,
      "boxes": [
       {
        "box": {
         "id": "obj-1",
         "maxclass": "inlet",
         "numinlets": 0,
         "numoutlets": 1,
         "patching_rect": [
          20.0,
          20.0,
          30.0,
          30.0
         ],
         "outlettype": [
          ""
         ],
         "comment": ""
        }
       },
       {
        "box": {
         "id": "obj-2",
         "maxclass": "newobj",
         "numinlets": 0,
         "numoutlets": 1,
         "patching_rect": [
          20.0,
          60.0,
          90.0,
          22.0
         ],
         "outlettype": [
          ""
         ],
         "text": "r ---pa_jweb"
        }
       },
       {
        "box": {
         "id": "obj-3",
         "maxclass": "jweb",
         "numinlets": 1,
         "numoutlets": 1,
         "patching_rect": [
          0.0,
          0.0,
          560.0,
          720.0
         ],
         "outlettype": [
          ""
         ],
         "url": "",
         "presentation": 1,
         "presentation_rect": [
          0.0,
          0.0,
          560.0,
          720.0
         ]
        }
       },
       {
        "box": {
         "id": "obj-4",
         "maxclass": "newobj",
         "numinlets": 0,
         "numoutlets": 1,
         "patching_rect": [
          600.0,
          20.0,
          80.0,
          22.0
         ],
         "outlettype": [
          ""
         ],
         "text": "r ---pa_pin"
        }
       },
       {
        "box": {
         "id": "obj-5",
         "maxclass": "newobj",
         "numinlets": 1,
         "numoutlets": 2,
         "patching_rect": [
          600.0,
          50.0,
          40.0,
          22.0
         ],
         "outlettype": [
          "int",
          "int"
         ],
         "text": "t i i"
        }
       },
       {
        "box": {
         "id": "obj-6",
         "maxclass": "newobj",
         "numinlets": 2,
         "numoutlets": 1,
         "patching_rect": [
          600.0,
          110.0,
          30.0,
          22.0
         ],
         "outlettype": [
          "int"
         ],
         "text": "i"
        }
       },
       {
        "box": {
         "id": "obj-7",
         "maxclass": "newobj",
         "numinlets": 0,
         "numoutlets": 1,
         "patching_rect": [
          700.0,
          80.0,
          100.0,
          22.0
         ],
         "outlettype": [
          ""
         ],
         "text": "r ---pa_opened"
        }
       },
       {
        "box": {
         "id": "obj-8",
         "maxclass": "newobj",
         "numinlets": 2,
         "numoutlets": 1,
         "patching_rect": [
          600.0,
          140.0,
          100.0,
          22.0
         ],
         "outlettype": [
          ""
         ],
         "text": "prepend topmost"
        }
       },
       {
        "box": {
         "id": "obj-9",
         "maxclass": "newobj",
         "numinlets": 1,
         "numoutlets": 2,
         "patching_rect": [
          600.0,
          170.0,
          80.0,
          22.0
         ],
         "outlettype": [
          "",
          ""
         ],
         "text": "thispatcher"
        }
       }
      ],
      "lines": [
       {
        "patchline": {
         "source": [
          "obj-2",
          0
         ],
         "destination": [
          "obj-3",
          0
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-4",
          0
         ],
         "destination": [
          "obj-5",
          0
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-5",
          1
         ],
         "destination": [
          "obj-6",
          1
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-5",
          0
         ],
         "destination": [
          "obj-8",
          0
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-7",
          0
         ],
         "destination": [
          "obj-6",
          0
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-6",
          0
         ],
         "destination": [
          "obj-8",
          0
         ]
        }
       },
       {
        "patchline": {
         "source": [
          "obj-8",
          0
         ],
         "destination": [
          "obj-9",
          0
         ]
        }
       }
      ]
     }
    }
   },
   {
    "box": {
     "id": "obj-tb2",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      460.0,
      100.0,
      30.0,
      22.0
     ],
     "outlettype": [
      "bang"
     ],
     "text": "t b"
    }
   },
   {
    "box": {
     "id": "obj-obmsg",
     "maxclass": "message",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      460.0,
      130.0,
      90.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "open_browser"
    }
   },
   {
    "box": {
     "id": "obj-node",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 2,
     "patching_rect": [
      460.0,
      200.0,
      260.0,
      22.0
     ],
     "outlettype": [
      "",
      ""
     ],
     "text": "node.script pa_main.js @autostart 1 @watch 0",
     "saved_object_attributes": {
      "autostart": 1,
      "defer": 0,
      "watch": 0
     }
    }
   },
   {
    "box": {
     "id": "obj-route",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 8,
     "patching_rect": [
      460.0,
      240.0,
      320.0,
      22.0
     ],
     "outlettype": [
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      ""
     ],
     "text": "route status kw1 kw2 win get_sr live pin"
    }
   },
   {
    "box": {
     "id": "obj-spin",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      660.0,
      270.0,
      80.0,
      22.0
     ],
     "text": "s ---pa_pin"
    }
   },
   {
    "box": {
     "id": "obj-prepend",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      300.0,
      270.0,
      80.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "prepend set"
    }
   },
   {
    "box": {
     "id": "obj-send",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 0,
     "patching_rect": [
      760.0,
      270.0,
      90.0,
      22.0
     ],
     "text": "s ---pa_jweb"
    }
   },
   {
    "box": {
     "id": "obj-defer",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      680.0,
      300.0,
      60.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "deferlow"
    }
   },
   {
    "box": {
     "id": "obj-v8",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      680.0,
      330.0,
      90.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "v8 pa_live.js"
    }
   },
   {
    "box": {
     "id": "obj-ltd",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 3,
     "patching_rect": [
      20.0,
      560.0,
      90.0,
      22.0
     ],
     "outlettype": [
      "bang",
      "int",
      "int"
     ],
     "text": "live.thisdevice"
    }
   },
   {
    "box": {
     "id": "obj-tinit",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 2,
     "patching_rect": [
      20.0,
      590.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "bang",
      "bang"
     ],
     "text": "t b b"
    }
   },
   {
    "box": {
     "id": "obj-on",
     "maxclass": "message",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      70.0,
      620.0,
      30.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "1"
    }
   },
   {
    "box": {
     "id": "obj-metro",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      70.0,
      650.0,
      70.0,
      22.0
     ],
     "outlettype": [
      "bang"
     ],
     "text": "metro 100"
    }
   },
   {
    "box": {
     "id": "obj-sr",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 2,
     "patching_rect": [
      160.0,
      620.0,
      80.0,
      22.0
     ],
     "outlettype": [
      "float",
      "float"
     ],
     "text": "samplerate~"
    }
   },
   {
    "box": {
     "id": "obj-psr",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      160.0,
      650.0,
      70.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "prepend sr"
    }
   },
   {
    "box": {
     "id": "obj-tick",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 17,
     "patching_rect": [
      20.0,
      690.0,
      420.0,
      22.0
     ],
     "outlettype": [
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang",
      "bang"
     ],
     "text": "t b b b b b b b b b b b b b b b b b"
    }
   },
   {
    "box": {
     "id": "obj-pack",
     "maxclass": "newobj",
     "numinlets": 17,
     "numoutlets": 1,
     "patching_rect": [
      20.0,
      980.0,
      420.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "pack 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0. 0."
    }
   },
   {
    "box": {
     "id": "obj-pmeter",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      20.0,
      1010.0,
      90.0,
      22.0
     ],
     "outlettype": [
      ""
     ],
     "text": "prepend meter"
    }
   },
   {
    "box": {
     "id": "obj-kL1",
     "maxclass": "newobj",
     "numinlets": 6,
     "numoutlets": 1,
     "patching_rect": [
      500.0,
      560.0,
      300.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "biquad~ 1.53512485958697 -2.69169618940638 1.19839281085285 -1.69065929318241 0.73248077421585"
    }
   },
   {
    "box": {
     "id": "obj-kL2",
     "maxclass": "newobj",
     "numinlets": 6,
     "numoutlets": 1,
     "patching_rect": [
      500.0,
      590.0,
      300.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "biquad~ 1. -2. 1. -1.99004745483398 0.99007225036621"
    }
   },
   {
    "box": {
     "id": "obj-sqKL",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      500.0,
      620.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "obj-kR1",
     "maxclass": "newobj",
     "numinlets": 6,
     "numoutlets": 1,
     "patching_rect": [
      820.0,
      560.0,
      300.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "biquad~ 1.53512485958697 -2.69169618940638 1.19839281085285 -1.69065929318241 0.73248077421585"
    }
   },
   {
    "box": {
     "id": "obj-kR2",
     "maxclass": "newobj",
     "numinlets": 6,
     "numoutlets": 1,
     "patching_rect": [
      820.0,
      590.0,
      300.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "biquad~ 1. -2. 1. -1.99004745483398 0.99007225036621"
    }
   },
   {
    "box": {
     "id": "obj-sqKR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      820.0,
      620.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "obj-pkL",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1140.0,
      620.0,
      70.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "peakamp~"
    }
   },
   {
    "box": {
     "id": "obj-pkR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1220.0,
      620.0,
      70.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "peakamp~"
    }
   },
   {
    "box": {
     "id": "obj-mLL",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1300.0,
      620.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "obj-mRR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1350.0,
      620.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "obj-mLR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1400.0,
      620.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "obj-sum",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1460.0,
      560.0,
      40.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "+~"
    }
   },
   {
    "box": {
     "id": "obj-half",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1460.0,
      590.0,
      50.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "*~ 0.5"
    }
   },
   {
    "box": {
     "id": "obj-fb",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 10,
     "patching_rect": [
      1460.0,
      620.0,
      300.0,
      22.0
     ],
     "outlettype": [
      "signal",
      "signal",
      "signal",
      "signal",
      "signal",
      "signal",
      "signal",
      "signal",
      "signal",
      "signal"
     ],
     "text": "fffb~ 10 31.25 2. 1.414"
    }
   },
   {
    "box": {
     "id": "obj-avgKL",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      500.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 bipolar"
    }
   },
   {
    "box": {
     "id": "obj-snKL",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      500.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgKR",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      820.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 bipolar"
    }
   },
   {
    "box": {
     "id": "obj-snKR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      820.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgLL",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1300.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 bipolar"
    }
   },
   {
    "box": {
     "id": "obj-snLL",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1300.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgRR",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1350.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 bipolar"
    }
   },
   {
    "box": {
     "id": "obj-snRR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1350.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgLR",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1400.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 bipolar"
    }
   },
   {
    "box": {
     "id": "obj-snLR",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1400.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB0",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1460.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB0",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1460.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB1",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1520.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB1",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1520.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB2",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1580.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB2",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1580.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB3",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1640.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB3",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1640.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB4",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1700.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB4",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1700.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB5",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1760.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB5",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1760.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB6",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1820.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB6",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1820.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB7",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1880.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB7",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1880.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB8",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      1940.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB8",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      1940.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   },
   {
    "box": {
     "id": "obj-avgB9",
     "maxclass": "newobj",
     "numinlets": 1,
     "numoutlets": 1,
     "patching_rect": [
      2000.0,
      660.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "signal"
     ],
     "text": "average~ 19200 rms"
    }
   },
   {
    "box": {
     "id": "obj-snB9",
     "maxclass": "newobj",
     "numinlets": 2,
     "numoutlets": 1,
     "patching_rect": [
      2000.0,
      860.0,
      55.0,
      22.0
     ],
     "outlettype": [
      "float"
     ],
     "text": "snapshot~"
    }
   }
  ],
  "lines": [
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-plugout",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-plugout",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-open",
      0
     ],
     "destination": [
      "obj-tb1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tb1",
      1
     ],
     "destination": [
      "obj-openmsg",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tb1",
      0
     ],
     "destination": [
      "obj-sopened",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-openmsg",
      0
     ],
     "destination": [
      "obj-pcontrol",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-pcontrol",
      0
     ],
     "destination": [
      "obj-window",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-browser",
      0
     ],
     "destination": [
      "obj-tb2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tb2",
      0
     ],
     "destination": [
      "obj-obmsg",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-obmsg",
      0
     ],
     "destination": [
      "obj-node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-node",
      0
     ],
     "destination": [
      "obj-route",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      0
     ],
     "destination": [
      "obj-prepend",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-prepend",
      0
     ],
     "destination": [
      "obj-status",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      7
     ],
     "destination": [
      "obj-send",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      6
     ],
     "destination": [
      "obj-spin",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      5
     ],
     "destination": [
      "obj-defer",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-defer",
      0
     ],
     "destination": [
      "obj-v8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-v8",
      0
     ],
     "destination": [
      "obj-node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-ltd",
      0
     ],
     "destination": [
      "obj-tinit",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tinit",
      1
     ],
     "destination": [
      "obj-on",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-on",
      0
     ],
     "destination": [
      "obj-metro",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tinit",
      0
     ],
     "destination": [
      "obj-sr",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-sr",
      0
     ],
     "destination": [
      "obj-psr",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-psr",
      0
     ],
     "destination": [
      "obj-node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      4
     ],
     "destination": [
      "obj-sr",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      1
     ],
     "destination": [
      "obj-kL1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      1
     ],
     "destination": [
      "obj-kR1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      2
     ],
     "destination": [
      "obj-kL2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      2
     ],
     "destination": [
      "obj-kR2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-kL1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kL1",
      0
     ],
     "destination": [
      "obj-kL2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kL2",
      0
     ],
     "destination": [
      "obj-sqKL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kL2",
      0
     ],
     "destination": [
      "obj-sqKL",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-sqKL",
      0
     ],
     "destination": [
      "obj-avgKL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-kR1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kR1",
      0
     ],
     "destination": [
      "obj-kR2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kR2",
      0
     ],
     "destination": [
      "obj-sqKR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-kR2",
      0
     ],
     "destination": [
      "obj-sqKR",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-sqKR",
      0
     ],
     "destination": [
      "obj-avgKR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-pkL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-pkR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-mLL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-mLL",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-mLL",
      0
     ],
     "destination": [
      "obj-avgLL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-mRR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-mRR",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-mRR",
      0
     ],
     "destination": [
      "obj-avgRR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-mLR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-mLR",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-mLR",
      0
     ],
     "destination": [
      "obj-avgLR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      0
     ],
     "destination": [
      "obj-sum",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-plugin",
      1
     ],
     "destination": [
      "obj-sum",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-sum",
      0
     ],
     "destination": [
      "obj-half",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-half",
      0
     ],
     "destination": [
      "obj-fb",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-metro",
      0
     ],
     "destination": [
      "obj-tick",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-pack",
      0
     ],
     "destination": [
      "obj-pmeter",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-pmeter",
      0
     ],
     "destination": [
      "obj-node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      0
     ],
     "destination": [
      "obj-avgB0",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      1
     ],
     "destination": [
      "obj-avgB1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      2
     ],
     "destination": [
      "obj-avgB2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      3
     ],
     "destination": [
      "obj-avgB3",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      4
     ],
     "destination": [
      "obj-avgB4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      5
     ],
     "destination": [
      "obj-avgB5",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      6
     ],
     "destination": [
      "obj-avgB6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      7
     ],
     "destination": [
      "obj-avgB7",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      8
     ],
     "destination": [
      "obj-avgB8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-fb",
      9
     ],
     "destination": [
      "obj-avgB9",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgKL",
      0
     ],
     "destination": [
      "obj-snKL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgKL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgKR",
      0
     ],
     "destination": [
      "obj-snKR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgKR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgLL",
      0
     ],
     "destination": [
      "obj-snLL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgLL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgRR",
      0
     ],
     "destination": [
      "obj-snRR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgRR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgLR",
      0
     ],
     "destination": [
      "obj-snLR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgLR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB0",
      0
     ],
     "destination": [
      "obj-snB0",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB0",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB1",
      0
     ],
     "destination": [
      "obj-snB1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB2",
      0
     ],
     "destination": [
      "obj-snB2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB3",
      0
     ],
     "destination": [
      "obj-snB3",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB3",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB4",
      0
     ],
     "destination": [
      "obj-snB4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB5",
      0
     ],
     "destination": [
      "obj-snB5",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB5",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB6",
      0
     ],
     "destination": [
      "obj-snB6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB7",
      0
     ],
     "destination": [
      "obj-snB7",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB7",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB8",
      0
     ],
     "destination": [
      "obj-snB8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-avgB9",
      0
     ],
     "destination": [
      "obj-snB9",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-route",
      3
     ],
     "destination": [
      "obj-avgB9",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      0
     ],
     "destination": [
      "obj-snKL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snKL",
      0
     ],
     "destination": [
      "obj-pack",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      1
     ],
     "destination": [
      "obj-snKR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snKR",
      0
     ],
     "destination": [
      "obj-pack",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      2
     ],
     "destination": [
      "obj-pkL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-pkL",
      0
     ],
     "destination": [
      "obj-pack",
      2
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      3
     ],
     "destination": [
      "obj-pkR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-pkR",
      0
     ],
     "destination": [
      "obj-pack",
      3
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      4
     ],
     "destination": [
      "obj-snLL",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snLL",
      0
     ],
     "destination": [
      "obj-pack",
      4
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      5
     ],
     "destination": [
      "obj-snRR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snRR",
      0
     ],
     "destination": [
      "obj-pack",
      5
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      6
     ],
     "destination": [
      "obj-snLR",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snLR",
      0
     ],
     "destination": [
      "obj-pack",
      6
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      7
     ],
     "destination": [
      "obj-snB0",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB0",
      0
     ],
     "destination": [
      "obj-pack",
      7
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      8
     ],
     "destination": [
      "obj-snB1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB1",
      0
     ],
     "destination": [
      "obj-pack",
      8
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      9
     ],
     "destination": [
      "obj-snB2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB2",
      0
     ],
     "destination": [
      "obj-pack",
      9
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      10
     ],
     "destination": [
      "obj-snB3",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB3",
      0
     ],
     "destination": [
      "obj-pack",
      10
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      11
     ],
     "destination": [
      "obj-snB4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB4",
      0
     ],
     "destination": [
      "obj-pack",
      11
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      12
     ],
     "destination": [
      "obj-snB5",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB5",
      0
     ],
     "destination": [
      "obj-pack",
      12
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      13
     ],
     "destination": [
      "obj-snB6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB6",
      0
     ],
     "destination": [
      "obj-pack",
      13
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      14
     ],
     "destination": [
      "obj-snB7",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB7",
      0
     ],
     "destination": [
      "obj-pack",
      14
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      15
     ],
     "destination": [
      "obj-snB8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB8",
      0
     ],
     "destination": [
      "obj-pack",
      15
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-tick",
      16
     ],
     "destination": [
      "obj-snB9",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "obj-snB9",
      0
     ],
     "destination": [
      "obj-pack",
      16
     ]
    }
   }
  ],
  "openrect": [
   0.0,
   0.0,
   220.0,
   169.0
  ],
  "devicewidth": 220.0,
  "dependency_cache": [],
  "latency": 0,
  "is_mpe": 0,
  "external_mpe_tuning_enabled": 0,
  "minimum_live_version": "",
  "minimum_max_version": "",
  "platform_compatibility": 0,
  "autosave": 0
 }
}