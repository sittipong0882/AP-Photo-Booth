@echo off
chcp 65001 >nul
title AP-ComPlus Drive Helper
color 0A
echo ========================================
echo   AP-ComPlus PhotoBooth - Drive Helper
echo ========================================
echo.
node "%~dp0drive-helper.js"
echo.
echo [Helper หยุดทำงานแล้ว]
pause