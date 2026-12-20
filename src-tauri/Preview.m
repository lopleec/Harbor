#import <AppKit/AppKit.h>
#import <QuickLookUI/QuickLookUI.h>
#import <objc/runtime.h>

// Set the running Dock tile independently of Launch Services' cached bundle icon.
void harbor_set_dock_icon(const unsigned char *bytes, size_t length) {
    NSData *data = [NSData dataWithBytes:bytes length:length];
    NSImage *icon = [[NSImage alloc] initWithData:data];
    if (icon.isValid) {
        NSApp.applicationIconImage = icon;
        [NSApp.dockTile display];
    }
#if !__has_feature(objc_arc)
    [icon release];
#endif
}

static char key;
void preview(void *pointer, const char *path, double x, double y, double width, double height, int mode) {
    NSView *web = (__bridge NSView *)pointer;
    QLPreviewView *view = objc_getAssociatedObject(web, &key);
    if (mode == 0 || mode == 1) {
        [view close];
        [view removeFromSuperview];
        objc_setAssociatedObject(web, &key, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        view = nil;
    }
    if (mode == 1 && path) {
        view = [[QLPreviewView alloc] initWithFrame:NSMakeRect(0,0,1,1) style:QLPreviewViewStyleNormal];
        objc_setAssociatedObject(web, &key, view, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        [web addSubview:view];
        view.previewItem = [NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
    }
    if (view) {
        view.hidden = mode == 3;
        if (!view.hidden) view.frame = NSMakeRect(x, web.isFlipped ? y : web.bounds.size.height-y-height, width, height);
    }
}
