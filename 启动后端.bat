@echo off
chcp 65001 >nul
title 获客软件 - 后端服务（关闭本窗口即停止服务）
cd /d "%~dp0"
echo ============================================
echo  获客软件 后端服务启动中...
echo  网页端：http://localhost:8080/
echo  手机端：http://192.168.31.251:8080
echo  关闭本窗口 = 停止后端服务
echo ============================================
echo.
"C:\Users\huge\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" server.js
pause
