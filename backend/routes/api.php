<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\CommitController;

Route::post('/commits', [CommitController::class, 'list']);
Route::post('/commits/report-pdf', [CommitController::class, 'reportPdf']);

