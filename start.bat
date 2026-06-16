@echo off
echo.
echo 🚀 Starting Pager App...
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python is not installed. Please install Python 3.9+
    echo Visit: https://www.python.org/downloads/
    pause
    exit /b 1
)

REM Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js is not installed. Please install Node.js 14+
    echo Visit: https://nodejs.org/
    pause
    exit /b 1
)

echo ✅ Python found: 
python --version
echo ✅ Node found:
node --version
echo.

echo 📦 Installing Python dependencies...
echo pip install -r requirements.txt
if errorlevel 1 (
    echo ❌ Failed to install Python dependencies
    pause
    exit /b 1
)

echo.
echo 📦 Installing Node dependencies...
call npm install
if errorlevel 1 (
    echo ❌ Failed to install Node dependencies
    pause
    exit /b 1
)

echo.
echo ==========================================
echo ✅ Setup complete!
echo ==========================================
echo.
echo To start the app:
echo.
echo 1. Command Prompt 1 (Backend):
echo    python app.py
echo.
echo 2. Command Prompt 2 (Frontend):
echo    npm run dev
echo.
echo Login with:
echo   Username: admin
echo   Password: admin123
echo.
echo Or:
echo   Username: user1
echo   Password: pass123
echo.
pause
