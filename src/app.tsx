/*
 * SPDX-License-Identifier: LGPL-2.1-or-later
 *
 * Copyright (C) 2017 Red Hat, Inc.
 */

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Breadcrumb, BreadcrumbItem } from '@patternfly/react-core/dist/esm/components/Breadcrumb/index.js';
import { Button } from '@patternfly/react-core/dist/esm/components/Button/index.js';
import { Page, PageBreadcrumb, PageSection } from '@patternfly/react-core/dist/esm/components/Page/index.js';
import { Title } from '@patternfly/react-core/dist/esm/components/Title/index.js';
import { Stack } from '@patternfly/react-core/dist/esm/layouts/Stack/index.js';

import cockpit from 'cockpit';
import { EmptyStatePanel } from 'cockpit-components-empty-state';

import { NotificationMethods } from './notification-methods/notification-methods.jsx';
import { EmailPage } from './notification-methods/email/email-page.jsx';
import { PostfixPage } from './notification-methods/email/postfix/postfix-page.jsx';
import { NotificationSources } from './notification-sources/notification-sources.jsx';

const _ = cockpit.gettext;

// The shared usePageLocation hook comes from a module that requires dequal.
function subscribeToLocation(callback: () => void) {
    cockpit.addEventListener("locationchanged", callback);
    return () => cockpit.removeEventListener("locationchanged", callback);
}

function getPath() {
    try {
        return cockpit.location.path;
    } catch (error) {
        // Cockpit's decoder throws for malformed percent escapes in a URL.
        if (error instanceof URIError)
            return null;
        throw error;
    }
}

export const Application = () => {
    const path = useSyncExternalStore(subscribeToLocation, getPath);
    const previousPath = useRef(path);
    const overview = path?.length === 0;
    const email = path?.length === 1 && path[0] === "email";
    const postfix = path?.[0] === "email" && path[1] === "postfix";
    const directory = postfix && path.length === 3 && path[2].startsWith("/") ? path[2] : undefined;
    const validPostfix = postfix && (path.length === 2 || directory !== undefined);
    let title;
    let content;
    if (overview) {
        title = _("Notifications");
        content = (
            <Stack hasGutter>
                <NotificationMethods />
                <NotificationSources />
            </Stack>
        );
    } else if (email) {
        title = _("Email");
        content = <EmailPage />;
    } else if (validPostfix) {
        title = directory ? _("Postfix configuration") : "Postfix";
        content = <PostfixPage directory={directory} />;
    } else {
        title = _("Page not found");
        content = (
            <EmptyStatePanel
                paragraph={_("This page does not exist.")}
                action={<Button component="a" href="#/">{_("Back to Notifications")}</Button>}
            />
        );
    }

    useEffect(() => {
        if (previousPath.current !== path && document.hasFocus() &&
            !document.activeElement?.closest("[role=dialog]"))
            document.getElementById("notifications-page-title")?.focus();
        previousPath.current = path;
    }, [path]);

    return (
        <Page className='pf-m-no-sidebar'>
            {!overview &&
                <PageBreadcrumb hasBodyWrapper={false}>
                    <Breadcrumb aria-label={_("Breadcrumb")}>
                        <BreadcrumbItem to="#/">{_("Notifications")}</BreadcrumbItem>
                        {validPostfix && <BreadcrumbItem to="#/email">{_("Email")}</BreadcrumbItem>}
                        {directory && <BreadcrumbItem to="#/email/postfix">Postfix</BreadcrumbItem>}
                        <BreadcrumbItem isActive>{title}</BreadcrumbItem>
                    </Breadcrumb>
                </PageBreadcrumb>}
            <PageSection hasBodyWrapper={false}>
                <Title headingLevel="h1" size="3xl" id="notifications-page-title" tabIndex={-1}>{title}</Title>
            </PageSection>
            <PageSection hasBodyWrapper={false}>
                {content}
            </PageSection>
        </Page>
    );
};
