<?php

/*
 * This file is part of the "Timesheet Sum" plugin for Kimai.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace KimaiPlugin\TimesheetSumBundle\EventSubscriber;

use App\Event\ThemeEvent;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Injects the selection-sum script into the timesheet listing pages.
 */
final class ThemeEventSubscriber implements EventSubscriberInterface
{
    /**
     * Routes of the pages that list timesheets with batch-selection checkboxes.
     */
    private const ROUTES = [
        'timesheet',
        'timesheet_paginated',
        'admin_timesheet',
        'admin_timesheet_paginated',
    ];

    public function __construct(
        private readonly RequestStack $requestStack,
        private readonly UrlGeneratorInterface $urlGenerator,
        private readonly TranslatorInterface $translator,
    ) {
    }

    public static function getSubscribedEvents(): array
    {
        return [
            ThemeEvent::JAVASCRIPT => ['renderJavascript', 100],
        ];
    }

    public function renderJavascript(ThemeEvent $event): void
    {
        if ($event->getUser() === null) {
            return;
        }

        $request = $this->requestStack->getMainRequest();
        if ($request === null || !\in_array($request->attributes->get('_route'), self::ROUTES, true)) {
            return;
        }

        $script = file_get_contents(__DIR__ . '/../Resources/js/timesheet-sum.js');
        if ($script === false) {
            return;
        }

        $config = [
            'url' => $this->urlGenerator->generate('timesheet_sum_durations'),
            'label' => $this->translator->trans('timesheet_sum.selected', [], 'messages'),
            'title' => $this->translator->trans('timesheet_sum.title', [], 'messages'),
        ];

        $json = json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR);

        $event->addContent(\sprintf("<script>\nwindow.TimesheetSumConfig = %s;\n%s\n</script>", $json, $script));
    }
}
