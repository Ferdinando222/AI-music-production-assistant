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
     "text": "Apri nel browser",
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
     "text": "Avvio...",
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
     "numoutlets": 1,
     "patching_rect": [
      300.0,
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
       760.0,
       680.0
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
          760.0,
          680.0
         ],
         "outlettype": [
          ""
         ],
         "url": "",
         "presentation": 1,
         "presentation_rect": [
          0.0,
          0.0,
          760.0,
          680.0
         ]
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
     "numoutlets": 2,
     "patching_rect": [
      460.0,
      240.0,
      80.0,
      22.0
     ],
     "outlettype": [
      "",
      ""
     ],
     "text": "route status"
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
      560.0,
      270.0,
      90.0,
      22.0
     ],
     "text": "s ---pa_jweb"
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
      0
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
      1
     ],
     "destination": [
      "obj-send",
      0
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