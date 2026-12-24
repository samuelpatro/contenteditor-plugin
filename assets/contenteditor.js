(() => {
  // resources/ts/empty-paragraphs.ts
  var emptyParagraphsEnabled = false;
  function enableEmptyParagraphs() {
    if (emptyParagraphsEnabled) {
      return;
    }
    emptyParagraphsEnabled = true;
    const originalBlur = ContentEdit.Text.prototype.blur;
    ContentEdit.Text.prototype.blur = function() {
      if (this.tagName() === "p" && !this.isFixed()) {
        if (this.isMounted()) {
          this._syncContent();
          if (!document.documentMode && !/Edge/.test(navigator.userAgent)) {
            this._domElement.blur();
          }
          this._domElement.removeAttribute("contenteditable");
        }
        return ContentEdit.Element.prototype.blur.call(this);
      }
      return originalBlur.call(this);
    };
    const originalKeyReturn = ContentEdit.Text.prototype._keyReturn;
    ContentEdit.Text.prototype._keyReturn = function(ev) {
      if (this.tagName() !== "p" || this.isFixed()) {
        return originalKeyReturn.call(this, ev);
      }
      ev.preventDefault();
      let selection = ContentSelect.Range.query(this._domElement);
      const [start, end] = selection.get();
      const tip = this.content.substring(0, start);
      const tail = this.content.substring(end);
      if (Boolean(ev.shiftKey) !== Boolean(ContentEdit.PREFER_LINE_BREAKS)) {
        let insertAt = start;
        let lineBreakStr = "<br>";
        if (this.content.length() === insertAt) {
          if (this.content.length() === 0 || !this.content.characters[insertAt - 1].isTag("br")) {
            lineBreakStr = "<br><br>";
          }
        }
        this.content = this.content.insert(insertAt, new HTMLString.String(lineBreakStr, true), true);
        this.updateInnerHTML();
        insertAt += 1;
        selection = new ContentSelect.Range(insertAt, insertAt);
        selection.select(this.domElement());
        this.taint();
        return;
      }
      if (this.can("spawn")) {
        this.content = tip.trim();
        this.updateInnerHTML();
        const element = new this.constructor("p", {}, tail.trim());
        const parent = this.parent();
        if (parent) {
          parent.attach(element, parent.children.indexOf(this) + 1);
        }
        element.focus();
        selection = new ContentSelect.Range(0, 0);
        selection.select(element.domElement());
        this.taint();
      }
    };
    const originalHtml = ContentEdit.Text.prototype.html;
    ContentEdit.Text.prototype.html = function(indent) {
      if (this.tagName() === "p" && !this.isFixed()) {
        const prefix = indent ?? "";
        if (!this._lastCached || this._modified !== undefined && this._lastCached < this._modified) {
          const content = ContentEdit.TRIM_WHITESPACE ? this.content.copy().trim() : this.content.copy();
          content.optimize();
          this._lastCached = Date.now();
          this._cached = content.html();
        }
        const le = ContentEdit.LINE_ENDINGS;
        const attrs = this._attributesToString();
        const parent = this.parent();
        const keepEmpty = !parent || parent.children.length > 1;
        const inner = this._cached || (keepEmpty ? "<br>" : "");
        return `${prefix}<${this._tagName}${attrs}>${le}` + `${prefix}${ContentEdit.INDENT}${inner}${le}` + `${prefix}</${this._tagName}>`;
      }
      return originalHtml.call(this, indent);
    };
  }

  // resources/ts/utils.ts
  var HTML5_VIDEO_MIME_TYPES = {
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    ogv: "video/ogg",
    ogg: "video/ogg"
  };
  function isSafeMediaUrl(url) {
    if (!url || typeof url !== "string") {
      return false;
    }
    const trimmed = url.trim();
    if (!trimmed) {
      return false;
    }
    if (trimmed.startsWith("/")) {
      return true;
    }
    return /^https?:\/\//i.test(trimmed);
  }
  function isSafeImageUrl(url) {
    if (!url || typeof url !== "string") {
      return false;
    }
    const trimmed = url.trim();
    if (!trimmed || /[\s"'<>]/.test(trimmed)) {
      return false;
    }
    if (trimmed.startsWith("/")) {
      return true;
    }
    return /^https?:\/\//i.test(trimmed);
  }
  function getHtml5VideoMimeType(url) {
    if (!url || typeof url !== "string") {
      return null;
    }
    const cleanPath = url.trim().split("#")[0].split("?")[0].toLowerCase();
    const match = cleanPath.match(/\.([a-z0-9]+)$/);
    if (!match) {
      return null;
    }
    return HTML5_VIDEO_MIME_TYPES[match[1]] ?? null;
  }
  function extractAltFromUrl(url) {
    const cleanPath = url.trim().split("#")[0].split("?")[0];
    const segments = cleanPath.split("/");
    const filename = segments[segments.length - 1] || "";
    try {
      return decodeURIComponent(filename);
    } catch {
      return filename;
    }
  }
  function unwrapFixtureHtml(html, expectedTag) {
    if (!html || typeof html !== "string") {
      return "";
    }
    const trimmed = html.trim();
    if (!trimmed.startsWith("<")) {
      return trimmed;
    }
    const normalizedExpected = expectedTag ? expectedTag.toLowerCase() : null;
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      const container = document.createElement("div");
      container.innerHTML = trimmed;
      if (container.children && container.children.length === 1 && container.firstElementChild) {
        const first = container.firstElementChild;
        const childTag = first.tagName.toLowerCase();
        if (!normalizedExpected || childTag === normalizedExpected) {
          return first.innerHTML.trim();
        }
      }
    }
    const match = trimmed.match(/^<([a-z][a-z0-9-]*)\b[^>]*>([\s\S]*)<\/\1>$/i);
    if (match) {
      const matchedTag = match[1].toLowerCase();
      if (!normalizedExpected || matchedTag === normalizedExpected) {
        return match[2].trim();
      }
    }
    return trimmed;
  }
  function getEndpointUrl(path) {
    const configuredBase = typeof window !== "undefined" && window.contentEditorConfig?.baseUrl ? window.contentEditorConfig.baseUrl : `${document.location.origin}/contenteditor`;
    const base = configuredBase.replace(/\/+$/, "");
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${base}${normalizedPath}`;
  }
  function getCsrfToken() {
    if (typeof window !== "undefined" && window.contentEditorConfig?.csrfToken) {
      return window.contentEditorConfig.csrfToken;
    }
    if (typeof document !== "undefined") {
      const meta = document.querySelector('meta[name="csrf-token"]');
      const content = meta?.getAttribute("content");
      if (content) {
        return content;
      }
    }
    return null;
  }
  function findRegionElement(fileName) {
    const elements = document.querySelectorAll("[data-file]");
    for (let i = 0;i < elements.length; i++) {
      if (elements[i].getAttribute("data-file") === fileName) {
        return elements[i];
      }
    }
    return null;
  }
  function parseDataTools(dataTools, defaultTools, allTools, isFixed) {
    const trimmed = typeof dataTools === "string" ? dataTools.trim() : undefined;
    let tools;
    switch (trimmed) {
      case "":
      case undefined:
        tools = defaultTools;
        break;
      case "*":
        tools = allTools;
        break;
      default:
        tools = [
          trimmed.split(",").map((tool) => tool.trim()).filter(Boolean)
        ];
    }
    if (isFixed && trimmed === "*") {
      return [["undo", "redo", "remove"]];
    }
    return tools;
  }
  function splitClassNames(className) {
    if (!className || typeof className !== "string") {
      return [];
    }
    return className.trim().split(/\s+/).filter(Boolean);
  }
  function isSvgPath(path) {
    if (!path || typeof path !== "string") {
      return false;
    }
    const clean = path.trim().split("#")[0].split("?")[0].toLowerCase();
    return clean.endsWith(".svg");
  }
  var activeBlockFolder = null;
  function setActiveBlockFolder(folder) {
    const trimmed = typeof folder === "string" ? folder.trim() : "";
    activeBlockFolder = trimmed !== "" ? trimmed : null;
  }
  function getActiveBlockFolder() {
    return activeBlockFolder;
  }

  // resources/ts/image-uploader.ts
  var FOLDER_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  var PARENT_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
  function attachCsrfHeader(xhr) {
    const token = getCsrfToken();
    if (token && typeof xhr.setRequestHeader === "function") {
      xhr.setRequestHeader("X-CSRF-TOKEN", token);
    }
  }
  function imageUploader(dialog) {
    let image = null;
    let xhr = null;
    let xhrComplete = null;
    let xhrProgress = null;
    let urlInput = null;
    let urlButton = null;
    let mediaButton = null;
    let mediaBrowser = null;
    let currentFolder = null;
    let urlLoadToken = 0;
    let mediaOpen = false;
    let mediaRequestToken = 0;
    function resetExternalState() {
      urlLoadToken += 1;
      const domEl = dialog.domElement();
      if (domEl) {
        ContentEdit.removeCSSClass(domEl, "ct-image-dialog--external");
        ContentEdit.removeCSSClass(domEl, "ct-image-dialog--vector");
      }
      if (urlInput) {
        urlInput.value = "";
      }
      if (urlButton) {
        ContentEdit.addCSSClass(urlButton, "ct-control--muted");
      }
    }
    function applyVectorState(filePath) {
      const domEl = dialog.domElement();
      if (!domEl) {
        return;
      }
      if (isSvgPath(filePath)) {
        ContentEdit.addCSSClass(domEl, "ct-image-dialog--vector");
      } else {
        ContentEdit.removeCSSClass(domEl, "ct-image-dialog--vector");
      }
    }
    function rotateImage(direction) {
      if (!image || image.isExternal || !image.filePath || isSvgPath(image.filePath)) {
        return;
      }
      xhrComplete = (readyEv) => {
        const target = readyEv.target;
        if (parseInt(String(target.readyState), 10) !== 4) {
          return;
        }
        xhr = null;
        xhrComplete = null;
        dialog.busy(false);
        if (parseInt(String(target.status), 10) === 200) {
          const response = JSON.parse(target.responseText);
          if (response.errors) {
            new ContentTools.FlashUI("no");
          } else if (image) {
            image = {
              ...image,
              size: response.size,
              url: response.url,
              filePath: response.filePath
            };
            dialog.populate(image.url, image.size);
          }
        } else {
          new ContentTools.FlashUI("no");
        }
      };
      dialog.busy(true);
      const formData = new FormData;
      formData.append("filePath", image.filePath);
      formData.append("direction", direction);
      xhr = new XMLHttpRequest;
      xhr.addEventListener("readystatechange", xhrComplete);
      xhr.open("POST", getEndpointUrl("/image/rotate"), true);
      attachCsrfHeader(xhr);
      xhr.send(formData);
    }
    function closeMediaBrowser() {
      mediaRequestToken += 1;
      mediaOpen = false;
      if (mediaBrowser?.parentNode) {
        mediaBrowser.parentNode.removeChild(mediaBrowser);
      }
      const domEl = dialog.domElement();
      if (domEl) {
        ContentEdit.removeCSSClass(domEl, "ct-image-dialog--media");
      }
    }
    function loadImageFromUrl(rawUrl) {
      const url = (rawUrl || "").trim();
      if (!isSafeImageUrl(url)) {
        new ContentTools.FlashUI("no");
        return;
      }
      closeMediaBrowser();
      urlLoadToken += 1;
      const token = urlLoadToken;
      dialog.busy(true);
      const probe = new Image;
      probe.onload = () => {
        if (token !== urlLoadToken || !dialog.isMounted()) {
          return;
        }
        dialog.busy(false);
        const width = probe.naturalWidth || probe.width;
        const height = probe.naturalHeight || probe.height;
        if (!width || !height) {
          new ContentTools.FlashUI("no");
          return;
        }
        image = {
          size: [width, height],
          alt: extractAltFromUrl(url),
          url,
          isExternal: true
        };
        const domEl = dialog.domElement();
        if (domEl) {
          ContentEdit.addCSSClass(domEl, "ct-image-dialog--external");
        }
        dialog.populate(image.url, image.size);
      };
      probe.onerror = () => {
        if (token !== urlLoadToken || !dialog.isMounted()) {
          return;
        }
        dialog.busy(false);
        new ContentTools.FlashUI("no");
      };
      probe.src = url;
    }
    function selectMediaFile(file, thumbEl) {
      mediaRequestToken += 1;
      const token = mediaRequestToken;
      const populateWithSize = (width, height) => {
        if (token !== mediaRequestToken || !dialog.isMounted()) {
          return;
        }
        dialog.busy(false);
        resetExternalState();
        closeMediaBrowser();
        image = {
          size: [width, height],
          alt: file.name,
          url: file.url,
          filePath: file.path
        };
        applyVectorState(file.path);
        dialog.populate(image.url, image.size);
      };
      if (thumbEl && thumbEl.complete && thumbEl.naturalWidth > 0 && thumbEl.naturalHeight > 0) {
        populateWithSize(thumbEl.naturalWidth, thumbEl.naturalHeight);
        return;
      }
      dialog.busy(true);
      const probe = new Image;
      probe.onload = () => {
        const width = probe.naturalWidth || probe.width;
        const height = probe.naturalHeight || probe.height;
        if (!width || !height) {
          if (token === mediaRequestToken && dialog.isMounted()) {
            dialog.busy(false);
            new ContentTools.FlashUI("no");
          }
          return;
        }
        populateWithSize(width, height);
      };
      probe.onerror = () => {
        if (token === mediaRequestToken && dialog.isMounted()) {
          dialog.busy(false);
          new ContentTools.FlashUI("no");
        }
      };
      probe.src = file.url;
    }
    function renderMediaBrowser(data) {
      if (!mediaBrowser) {
        return;
      }
      while (mediaBrowser.firstChild) {
        mediaBrowser.removeChild(mediaBrowser.firstChild);
      }
      const header = document.createElement("div");
      header.setAttribute("class", "ct-media-browser__header");
      const breadcrumbs = document.createElement("div");
      breadcrumbs.setAttribute("class", "ct-media-browser__breadcrumbs");
      const rootCrumb = document.createElement("button");
      rootCrumb.setAttribute("type", "button");
      rootCrumb.setAttribute("class", "ct-media-browser__crumb");
      rootCrumb.textContent = ContentEdit._("Media");
      rootCrumb.addEventListener("click", () => loadMediaFolder("/"));
      breadcrumbs.appendChild(rootCrumb);
      const folderPath = data.folder || "/";
      if (folderPath !== "/") {
        const parts = folderPath.replace(/^\/+|\/+$/g, "").split("/");
        let accum = "";
        for (const part of parts) {
          accum += `/${part}`;
          const targetPath = accum;
          const sep = document.createElement("span");
          sep.setAttribute("class", "ct-media-browser__sep");
          sep.textContent = "/";
          breadcrumbs.appendChild(sep);
          const crumb = document.createElement("button");
          crumb.setAttribute("type", "button");
          crumb.setAttribute("class", "ct-media-browser__crumb");
          crumb.textContent = part;
          crumb.addEventListener("click", () => loadMediaFolder(targetPath));
          breadcrumbs.appendChild(crumb);
        }
      }
      header.appendChild(breadcrumbs);
      const closeBtn = document.createElement("button");
      closeBtn.setAttribute("type", "button");
      closeBtn.setAttribute("class", "ct-media-browser__close");
      closeBtn.textContent = "×";
      closeBtn.setAttribute("title", ContentEdit._("Close"));
      closeBtn.addEventListener("click", () => closeMediaBrowser());
      header.appendChild(closeBtn);
      mediaBrowser.appendChild(header);
      const grid = document.createElement("div");
      grid.setAttribute("class", "ct-media-browser__grid");
      if (data.parent !== null && data.parent !== undefined) {
        const parentPath = data.parent;
        const parentTile = document.createElement("button");
        parentTile.setAttribute("type", "button");
        parentTile.setAttribute("class", "ct-media-browser__item ct-media-browser__item--folder");
        const parentIcon = document.createElement("div");
        parentIcon.setAttribute("class", "ct-media-browser__folder-icon");
        parentIcon.innerHTML = PARENT_ICON_SVG;
        parentTile.appendChild(parentIcon);
        const parentLabel = document.createElement("div");
        parentLabel.setAttribute("class", "ct-media-browser__label");
        parentLabel.textContent = "..";
        parentTile.appendChild(parentLabel);
        parentTile.addEventListener("click", () => loadMediaFolder(parentPath));
        grid.appendChild(parentTile);
      }
      const folders = data.folders || [];
      for (const folder of folders) {
        const tile = document.createElement("button");
        tile.setAttribute("type", "button");
        tile.setAttribute("class", "ct-media-browser__item ct-media-browser__item--folder");
        const icon = document.createElement("div");
        icon.setAttribute("class", "ct-media-browser__folder-icon");
        icon.innerHTML = FOLDER_ICON_SVG;
        tile.appendChild(icon);
        const label = document.createElement("div");
        label.setAttribute("class", "ct-media-browser__label");
        label.textContent = folder.name;
        label.setAttribute("title", folder.name);
        tile.appendChild(label);
        tile.addEventListener("click", () => loadMediaFolder(folder.path));
        grid.appendChild(tile);
      }
      const files = data.files || [];
      for (const file of files) {
        const tile = document.createElement("button");
        tile.setAttribute("type", "button");
        tile.setAttribute("class", "ct-media-browser__item ct-media-browser__item--image");
        const thumbWrap = document.createElement("div");
        thumbWrap.setAttribute("class", "ct-media-browser__thumb");
        const thumb = document.createElement("img");
        thumb.setAttribute("src", file.url);
        thumb.setAttribute("alt", file.name);
        thumb.setAttribute("loading", "lazy");
        thumbWrap.appendChild(thumb);
        tile.appendChild(thumbWrap);
        const label = document.createElement("div");
        label.setAttribute("class", "ct-media-browser__label");
        label.textContent = file.name;
        label.setAttribute("title", file.name);
        tile.appendChild(label);
        tile.addEventListener("click", () => selectMediaFile(file, thumb));
        grid.appendChild(tile);
      }
      if (!folders.length && !files.length) {
        const empty = document.createElement("div");
        empty.setAttribute("class", "ct-media-browser__empty");
        empty.textContent = ContentEdit._("No images in this folder");
        grid.appendChild(empty);
      }
      mediaBrowser.appendChild(grid);
    }
    function loadMediaFolder(folder) {
      mediaRequestToken += 1;
      const token = mediaRequestToken;
      let url = getEndpointUrl("/media/list");
      if (folder !== undefined && folder !== null && folder !== "") {
        url += `?folder=${encodeURIComponent(folder)}`;
      }
      dialog.busy(true);
      const req = new XMLHttpRequest;
      req.addEventListener("readystatechange", (ev) => {
        const target = ev.target;
        if (parseInt(String(target.readyState), 10) !== 4) {
          return;
        }
        if (token !== mediaRequestToken || !dialog.isMounted()) {
          return;
        }
        dialog.busy(false);
        if (parseInt(String(target.status), 10) === 200) {
          try {
            const data = JSON.parse(target.responseText);
            currentFolder = data.folder || "/";
            mediaOpen = true;
            if (!mediaBrowser) {
              mediaBrowser = document.createElement("div");
              mediaBrowser.setAttribute("class", "ct-media-browser");
            }
            if (dialog._domView && mediaBrowser.parentNode !== dialog._domView) {
              dialog._domView.appendChild(mediaBrowser);
            }
            const domEl = dialog.domElement();
            if (domEl) {
              ContentEdit.addCSSClass(domEl, "ct-image-dialog--media");
            }
            renderMediaBrowser(data);
          } catch {
            new ContentTools.FlashUI("no");
          }
        } else {
          new ContentTools.FlashUI("no");
        }
      });
      req.open("GET", url, true);
      req.send();
    }
    dialog.addEventListener("imageuploader.mount", () => {
      currentFolder = getActiveBlockFolder();
      const leftGroup = dialog._domControls?.querySelector(".ct-control-group--left");
      if (!leftGroup) {
        return;
      }
      mediaButton = ContentTools.DialogUI.createDiv(["ct-control", "ct-control--text", "ct-control--media"]);
      mediaButton.textContent = ContentEdit._("Media Library");
      leftGroup.appendChild(mediaButton);
      mediaButton.addEventListener("click", (ev) => {
        ev.preventDefault();
        if (mediaOpen) {
          closeMediaBrowser();
        } else {
          loadMediaFolder(currentFolder);
        }
      });
      urlInput = document.createElement("input");
      urlInput.setAttribute("class", "ct-image-dialog__url-input");
      urlInput.setAttribute("name", "url");
      urlInput.setAttribute("type", "text");
      urlInput.setAttribute("placeholder", `${ContentEdit._("Paste image URL")}...`);
      leftGroup.appendChild(urlInput);
      urlButton = ContentTools.DialogUI.createDiv([
        "ct-control",
        "ct-control--text",
        "ct-control--url",
        "ct-control--muted"
      ]);
      urlButton.textContent = ContentEdit._("Load");
      leftGroup.appendChild(urlButton);
      urlInput.addEventListener("input", () => {
        if (!urlInput || !urlButton) {
          return;
        }
        if (urlInput.value.trim()) {
          ContentEdit.removeCSSClass(urlButton, "ct-control--muted");
        } else {
          ContentEdit.addCSSClass(urlButton, "ct-control--muted");
        }
      });
      urlInput.addEventListener("keypress", (ev) => {
        if ((ev.key === "Enter" || ev.keyCode === 13) && urlInput) {
          ev.preventDefault();
          loadImageFromUrl(urlInput.value);
        }
      });
      urlButton.addEventListener("click", (ev) => {
        ev.preventDefault();
        if (!urlButton || !urlInput) {
          return;
        }
        const cssClass = urlButton.getAttribute("class") || "";
        if (!cssClass.includes("ct-control--muted")) {
          loadImageFromUrl(urlInput.value);
        }
      });
    });
    dialog.addEventListener("imageuploader.unmount", () => {
      closeMediaBrowser();
      urlLoadToken += 1;
      urlInput = null;
      urlButton = null;
      mediaButton = null;
      mediaBrowser = null;
      currentFolder = null;
    });
    dialog.addEventListener("imageuploader.cancelUpload", () => {
      if (xhr) {
        if (xhrProgress) {
          xhr.upload.removeEventListener("progress", xhrProgress);
        }
        if (xhrComplete) {
          xhr.removeEventListener("readystatechange", xhrComplete);
        }
        xhr.abort();
      }
      dialog.state("empty");
    });
    dialog.addEventListener("imageuploader.clear", () => {
      resetExternalState();
      closeMediaBrowser();
      dialog.clear();
      image = null;
    });
    dialog.addEventListener("imageuploader.rotateccw", () => {
      rotateImage("CCW");
    });
    dialog.addEventListener("imageuploader.rotatecw", () => {
      rotateImage("CW");
    });
    dialog.addEventListener("imageuploader.fileready", (ev) => {
      const uploadFolder = mediaOpen ? currentFolder : getActiveBlockFolder();
      closeMediaBrowser();
      resetExternalState();
      const file = ev.detail().file;
      xhrProgress = (progressEv) => {
        if (progressEv.total > 0) {
          dialog.progress(progressEv.loaded / progressEv.total * 100);
        }
      };
      xhrComplete = (readyEv) => {
        const target = readyEv.target;
        if (parseInt(String(target.readyState), 10) !== 4) {
          return;
        }
        xhr = null;
        xhrProgress = null;
        xhrComplete = null;
        if (parseInt(String(target.status), 10) === 200) {
          const response = JSON.parse(target.responseText);
          if (response.errors) {
            for (const k of Object.keys(response.errors)) {
              console.log(response.errors[k]);
            }
            new ContentTools.FlashUI("no");
          } else {
            image = {
              size: response.size,
              alt: response.filename,
              url: response.url,
              filePath: response.filePath
            };
            applyVectorState(response.filePath);
            dialog.populate(image.url, image.size);
          }
        } else {
          new ContentTools.FlashUI("no");
        }
      };
      dialog.state("uploading");
      dialog.progress(0);
      const formData = new FormData;
      formData.append("image", file);
      if (uploadFolder) {
        formData.append("folder", uploadFolder);
      }
      xhr = new XMLHttpRequest;
      xhr.upload.addEventListener("progress", xhrProgress);
      xhr.addEventListener("readystatechange", xhrComplete);
      xhr.open("POST", getEndpointUrl("/image/upload"), true);
      attachCsrfHeader(xhr);
      xhr.send(formData);
    });
    dialog.addEventListener("imageuploader.save", () => {
      if (!image) {
        return;
      }
      if (image.isExternal) {
        dialog.save(image.url, image.size, {
          alt: image.alt,
          "data-ce-max-width": image.size[0]
        });
        return;
      }
      xhrComplete = (readyEv) => {
        const target = readyEv.target;
        if (parseInt(String(target.readyState), 10) !== 4) {
          return;
        }
        xhr = null;
        xhrComplete = null;
        dialog.busy(false);
        if (parseInt(String(target.status), 10) === 200) {
          const response = JSON.parse(target.responseText);
          dialog.save(response.filePath, response.size, {
            alt: response.alt,
            "data-ce-max-width": response.size[0]
          });
        } else {
          new ContentTools.FlashUI("no");
        }
      };
      dialog.busy(true);
      const formData = new FormData;
      formData.append("url", image.url);
      formData.append("filePath", image.filePath ?? "");
      formData.append("width", String(image.size[0]));
      formData.append("height", String(image.size[1]));
      formData.append("alt", image.alt);
      const cropRegion = dialog.cropRegion();
      if (cropRegion) {
        formData.append("crop", String(cropRegion));
      }
      xhr = new XMLHttpRequest;
      xhr.addEventListener("readystatechange", xhrComplete);
      xhr.open("POST", getEndpointUrl("/image/save"), true);
      attachCsrfHeader(xhr);
      xhr.send(formData);
    });
  }

  // resources/ts/tools.ts
  function extendTool(ParentRef, name, label, icon, tagName) {
    const Parent = ParentRef;
    function CustomTool(...args) {
      return Parent.apply(this, args);
    }
    for (const key of Object.keys(Parent)) {
      CustomTool[key] = Parent[key];
    }
    const prototype = { constructor: CustomTool };
    Object.setPrototypeOf(prototype, Parent.prototype);
    CustomTool.prototype = prototype;
    const tool = CustomTool;
    ContentTools.ToolShelf.stow(tool, icon);
    tool.label = label;
    tool.icon = icon;
    if (tagName) {
      tool.tagName = tagName;
    }
    ContentTools.Tools[name] = tool;
    return tool;
  }
  function setupMultiClassSupport() {
    const originalDomAdd = ContentEdit.addCSSClass;
    ContentEdit.addCSSClass = function(domElement, className) {
      const tokens = splitClassNames(className);
      if (tokens.length <= 1) {
        return originalDomAdd(domElement, className);
      }
      for (const token of tokens) {
        originalDomAdd(domElement, token);
      }
    };
    const originalDomRemove = ContentEdit.removeCSSClass;
    ContentEdit.removeCSSClass = function(domElement, className) {
      const tokens = splitClassNames(className);
      if (tokens.length <= 1) {
        return originalDomRemove(domElement, className);
      }
      for (const token of tokens) {
        originalDomRemove(domElement, token);
      }
    };
    const originalElHas = ContentEdit.Element.prototype.hasCSSClass;
    ContentEdit.Element.prototype.hasCSSClass = function(className) {
      const tokens = splitClassNames(className);
      if (tokens.length <= 1) {
        return originalElHas.call(this, className);
      }
      return tokens.every((token) => originalElHas.call(this, token));
    };
    const originalElAdd = ContentEdit.Element.prototype.addCSSClass;
    ContentEdit.Element.prototype.addCSSClass = function(className) {
      const tokens = splitClassNames(className);
      if (tokens.length <= 1) {
        return originalElAdd.call(this, className);
      }
      let result;
      for (const token of tokens) {
        result = originalElAdd.call(this, token);
      }
      return result;
    };
    const originalElRemove = ContentEdit.Element.prototype.removeCSSClass;
    ContentEdit.Element.prototype.removeCSSClass = function(className) {
      const tokens = splitClassNames(className);
      if (tokens.length <= 1) {
        return originalElRemove.call(this, className);
      }
      let result;
      for (const token of tokens) {
        result = originalElRemove.call(this, token);
      }
      return result;
    };
  }
  function registerHorizontalRuleTool() {
    ContentEdit.TagNames.get().register(ContentEdit.Static, "hr");
    const hrTool = extendTool(ContentTools.Tool, "HorizontalRule", "Horizontal rule", "hr");
    hrTool.canApply = function(element) {
      return Boolean(element && !element.isFixed() && element.parent());
    };
    hrTool.apply = function(element, selection, callback) {
      const toolDetail = { tool: this, element, selection };
      if (!this.dispatchEditorEvent("tool-apply", toolDetail)) {
        return;
      }
      const hr = new ContentEdit.Static("hr", {}, "");
      const [node, index] = this._insertAt(element);
      node.parent()?.attach(hr, index);
      callback(true);
      this.dispatchEditorEvent("tool-applied", toolDetail);
    };
  }
  function registerCustomTools() {
    ContentTools.RESTRICTED_ATTRIBUTES["*"] = [];
    ContentTools.Tools.Bold.tagName = "strong";
    ContentTools.Tools.Italic.tagName = "em";
    setupMultiClassSupport();
    extendTool(ContentTools.Tools.Heading, "Subheading3", "Subheading3", "subheading3", "h3");
    extendTool(ContentTools.Tools.Heading, "Subheading4", "Subheading4", "subheading4", "h4");
    extendTool(ContentTools.Tools.Heading, "Subheading5", "Subheading5", "subheading5", "h5");
    extendTool(ContentTools.Tools.Heading, "Small", "Small", "small", "small");
    registerHorizontalRuleTool();
  }

  // resources/ts/video-dialog.ts
  function setupHtml5VideoSupport() {
    const VideoDialog = ContentTools.VideoDialog;
    const originalMount = VideoDialog.prototype.mount;
    const originalPreview = VideoDialog.prototype.preview;
    const originalClearPreview = VideoDialog.prototype.clearPreview;
    const originalUnmount = VideoDialog.prototype.unmount;
    VideoDialog.prototype.mount = function() {
      this._html5ManuallyToggled = false;
      this._videoSize = null;
      const result = originalMount.call(this);
      this._domInput.setAttribute("placeholder", `${ContentEdit._("Paste YouTube, Vimeo, or video file URL")}...`);
      const toggleLabel = document.createElement("label");
      toggleLabel.setAttribute("class", "ct-video-dialog__html5-toggle");
      this._domHtml5Toggle = document.createElement("input");
      this._domHtml5Toggle.setAttribute("type", "checkbox");
      this._domHtml5Toggle.setAttribute("name", "html5");
      toggleLabel.appendChild(this._domHtml5Toggle);
      toggleLabel.appendChild(document.createTextNode(` ${ContentEdit._("HTML5")}`));
      this._domButton.parentNode?.insertBefore(toggleLabel, this._domButton);
      this._domHtml5Toggle.addEventListener("change", () => {
        this._html5ManuallyToggled = true;
        this._updateVideoPreview();
      });
      return result;
    };
    VideoDialog.prototype.clearPreview = function() {
      this._videoSize = null;
      return originalClearPreview.call(this);
    };
    VideoDialog.prototype.preview = function(url, options) {
      if (options?.html5) {
        this.clearPreview();
        const video = document.createElement("video");
        video.setAttribute("controls", "");
        video.setAttribute("class", "ct-video-dialog__video");
        const source = document.createElement("source");
        source.setAttribute("src", url);
        if (options.mimeType) {
          source.setAttribute("type", options.mimeType);
        }
        video.appendChild(source);
        video.addEventListener("loadedmetadata", () => {
          if (video.videoWidth && video.videoHeight) {
            this._videoSize = [video.videoWidth, video.videoHeight];
          }
        });
        this._domPreview = video;
        this._domView.appendChild(this._domPreview);
        return this._domPreview;
      }
      return originalPreview.call(this, url);
    };
    VideoDialog.prototype._updateVideoPreview = function() {
      const url = this._domInput.value.trim();
      if (!url || !isSafeMediaUrl(url)) {
        this.clearPreview();
        return;
      }
      const embedUrl = ContentTools.getEmbedVideoURL(url);
      const mimeType = getHtml5VideoMimeType(url);
      if (!this._html5ManuallyToggled && this._domHtml5Toggle) {
        if (mimeType) {
          this._domHtml5Toggle.checked = true;
        } else if (embedUrl) {
          this._domHtml5Toggle.checked = false;
        }
      }
      if (this._domHtml5Toggle?.checked) {
        this.preview(url, { html5: true, mimeType });
      } else if (embedUrl) {
        this.preview(embedUrl);
      } else {
        this.clearPreview();
      }
    };
    VideoDialog.prototype.save = function() {
      const url = this._domInput.value.trim();
      if (!url || !isSafeMediaUrl(url)) {
        return this.dispatchEvent(this.createEvent("save", { url: "" }));
      }
      const mimeType = getHtml5VideoMimeType(url);
      const isHtml5 = this._domHtml5Toggle ? this._html5ManuallyToggled ? this._domHtml5Toggle.checked : this._domHtml5Toggle.checked || Boolean(mimeType) : Boolean(mimeType);
      if (isHtml5) {
        return this.dispatchEvent(this.createEvent("save", {
          url,
          html5: true,
          mimeType,
          size: this._videoSize
        }));
      }
      const embedUrl = ContentTools.getEmbedVideoURL(url);
      return this.dispatchEvent(this.createEvent("save", {
        url: embedUrl || url,
        html5: false
      }));
    };
    VideoDialog.prototype.unmount = function() {
      this._domHtml5Toggle = null;
      this._videoSize = null;
      return originalUnmount.call(this);
    };
    VideoDialog.prototype._addDOMEventListeners = function() {
      ContentTools.DialogUI.prototype._addDOMEventListeners.call(this);
      this._domInput.addEventListener("input", (ev) => {
        const target = ev.target;
        if (target.value.trim()) {
          ContentEdit.removeCSSClass(this._domButton, "ct-control--muted");
        } else {
          ContentEdit.addCSSClass(this._domButton, "ct-control--muted");
          this._html5ManuallyToggled = false;
        }
        if (this._updatePreviewTimeout) {
          clearTimeout(this._updatePreviewTimeout);
        }
        this._updatePreviewTimeout = setTimeout(() => {
          this._updateVideoPreview();
        }, 500);
      });
      this._domInput.addEventListener("keypress", (ev) => {
        if (ev.key === "Enter" || ev.keyCode === 13) {
          this.save();
        }
      });
      this._domButton.addEventListener("click", (ev) => {
        ev.preventDefault();
        const cssClass = this._domButton.getAttribute("class") || "";
        if (!cssClass.includes("ct-control--muted")) {
          this.save();
        }
      });
    };
    ContentTools.Tools.Video.apply = function(element, selection, callback) {
      const toolDetail = { tool: this, element, selection };
      if (!this.dispatchEditorEvent("tool-apply", toolDetail)) {
        return;
      }
      if (element.storeState) {
        element.storeState();
      }
      const app = ContentTools.EditorApp.get();
      const modal = new ContentTools.ModalUI;
      const dialog = new ContentTools.VideoDialog;
      dialog.addEventListener("cancel", () => {
        modal.hide();
        dialog.hide();
        if (element.restoreState) {
          element.restoreState();
        }
        callback(false);
      });
      dialog.addEventListener("save", (ev) => {
        const detail = ev.detail();
        const url = detail.url;
        const applied = Boolean(url);
        if (url) {
          let video;
          if (detail.html5) {
            const width = detail.size && detail.size[0] || ContentTools.DEFAULT_VIDEO_WIDTH;
            const height = detail.size && detail.size[1] || ContentTools.DEFAULT_VIDEO_HEIGHT;
            const sourceAttrs = { src: url };
            if (detail.mimeType) {
              sourceAttrs.type = detail.mimeType;
            }
            video = new ContentEdit.Video("video", {
              controls: "",
              height,
              width
            }, [sourceAttrs]);
          } else {
            video = new ContentEdit.Video("iframe", {
              frameborder: 0,
              height: ContentTools.DEFAULT_VIDEO_HEIGHT,
              src: url,
              width: ContentTools.DEFAULT_VIDEO_WIDTH
            });
          }
          const [node, index] = this._insertAt(element);
          node.parent()?.attach(video, index);
          video.focus();
        } else if (element.restoreState) {
          element.restoreState();
        }
        modal.hide();
        dialog.hide();
        callback(applied);
        if (applied) {
          this.dispatchEditorEvent("tool-applied", toolDetail);
        }
      });
      app.attach(modal);
      app.attach(dialog);
      modal.show();
      dialog.show();
    };
  }

  // resources/ts/index.ts
  function applyEditorTranslations(locale, translations) {
    if (!locale || !translations || typeof ContentEdit.addTranslations !== "function") {
      return;
    }
    ContentEdit.addTranslations(locale, translations);
    ContentEdit.LANGUAGE = locale;
  }
  if (typeof window !== "undefined" && window.contentEditorConfig) {
    applyEditorTranslations(window.contentEditorConfig.locale, window.contentEditorConfig.translations);
  }
  var editor = ContentTools.EditorApp.get();
  editor.init("[data-editable], [data-fixture]", "data-file", (domElement) => domElement.hasAttribute("data-fixture"));
  registerCustomTools();
  setupHtml5VideoSupport();
  ContentTools.IMAGE_UPLOADER = imageUploader;
  editor.addEventListener("saved", function(ev) {
    editor.busy(true);
    const regions = ev.detail().regions;
    const saves = [];
    for (const name of Object.keys(regions)) {
      const regionElement = findRegionElement(name);
      if (!regionElement) {
        continue;
      }
      const component = regionElement.dataset.component;
      if (!component) {
        continue;
      }
      const content = regionElement.hasAttribute("data-fixture") ? unwrapFixtureHtml(regions[name], regionElement.tagName) : regions[name];
      saves.push(Promise.resolve(oc.ajax(component, {
        data: {
          file: name,
          content
        }
      })));
    }
    Promise.all(saves).then(() => new ContentTools.FlashUI("ok"), () => new ContentTools.FlashUI("no")).finally(() => editor.busy(false));
  });
  var defaultTools = null;
  ContentEdit.Root.get().bind("focus", (element) => {
    if (!element || typeof element.closest !== "function") {
      return;
    }
    if (defaultTools === null) {
      defaultTools = editor.toolbox().tools();
    }
    const region = element.closest((node) => node.type() === "Region" || node.type() === "Fixture");
    const regionEl = region ? region.domElement() : null;
    setActiveBlockFolder(regionEl ? regionEl.dataset.folder : null);
    const dataTools = regionEl ? regionEl.dataset.tools : undefined;
    const tools = parseDataTools(dataTools, defaultTools, ContentTools.DEFAULT_TOOLS, element.isFixed());
    if (editor.toolbox().tools() !== tools) {
      editor.toolbox().tools(tools);
    }
  });
  window.editor = editor;
  window.enableEmptyParagraphs = enableEmptyParagraphs;
  window.applyEditorTranslations = applyEditorTranslations;
})();
