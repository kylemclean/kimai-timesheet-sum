<?php

/*
 * This file is part of the "Timesheet Sum" plugin for Kimai.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace KimaiPlugin\TimesheetSumBundle\Controller;

use App\Entity\Timesheet;
use App\Repository\TimesheetRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Returns the durations (in seconds) of the requested timesheet records,
 * so the frontend can sum up the selected rows.
 */
#[Route(path: '/timesheet-sum')]
#[IsGranted('IS_AUTHENTICATED_REMEMBERED')]
final class TimesheetSumController extends AbstractController
{
    public const MAX_IDS = 1000;

    #[Route(path: '/durations', name: 'timesheet_sum_durations', methods: ['GET'])]
    public function durations(Request $request, TimesheetRepository $repository): JsonResponse
    {
        $ids = [];
        foreach (explode(',', (string) $request->query->get('ids', '')) as $id) {
            $id = (int) trim($id);
            if ($id > 0) {
                $ids[$id] = $id;
            }
        }

        if (\count($ids) > self::MAX_IDS) {
            return $this->json(['error' => 'Too many ids, maximum is ' . self::MAX_IDS], 400);
        }

        $durations = [];
        $running = [];

        if (\count($ids) > 0) {
            $now = time();
            /** @var Timesheet[] $timesheets */
            $timesheets = $repository->findBy(['id' => array_values($ids)]);
            foreach ($timesheets as $timesheet) {
                if (!$this->isGranted('view', $timesheet)) {
                    continue;
                }
                $id = (string) $timesheet->getId();
                $begin = $timesheet->getBegin();
                if ($timesheet->getEnd() === null && $begin !== null) {
                    // running records have no stored duration yet: use the time elapsed so far
                    $durations[$id] = max(0, $now - $begin->getTimestamp() - $this->getBreak($timesheet));
                    $running[] = $timesheet->getId();
                } else {
                    $durations[$id] = (int) $timesheet->getDuration(true);
                }
            }
        }

        return $this->json([
            'durations' => (object) $durations,
            'running' => $running,
        ]);
    }

    private function getBreak(Timesheet $timesheet): int
    {
        // breaks were added in a later Kimai 2.x release
        return method_exists($timesheet, 'getBreak') ? (int) $timesheet->getBreak() : 0;
    }
}
