#include "raylib.h"
#include <math.h>
#include <stdlib.h>
#include <stdbool.h>
#include <stdio.h>

#define BOARD_SIZE 8
#define TILE_SIZE 72
#define BOARD_OFFSET_X 62
#define BOARD_OFFSET_Y 130
#define WIN_W 700
#define WIN_H 820

// ألوان مستوحاة من واجهة ZAKI
#define ZAKI_BG        (Color){ 10, 10, 12, 255 }
#define ZAKI_CARD      (Color){ 22, 22, 26, 255 }
#define ZAKI_BORDER    (Color){ 48, 48, 54, 255 }
#define ZAKI_TILE_DARK (Color){ 18, 18, 22, 255 }
#define ZAKI_TILE_LITE (Color){ 34, 34, 40, 255 }
#define ZAKI_GLOW      (Color){ 255, 255, 255, 35 }

typedef enum { EMPTY = 0, PAWN, ROOK, KNIGHT, BISHOP, QUEEN, KING } PieceType;
typedef enum { NONE = 0, WHITE_P, BLACK_P } PieceColor;

typedef struct {
    PieceType type;
    PieceColor color;
    bool moved;
} Piece;

typedef struct {
    bool active;
    Piece piece;
    Vector2 startPos;
    Vector2 endPos;
    float progress;
} MoveAnim;

typedef struct {
    bool active;
    Vector2 pos;
    float radius;
    float alpha;
} PulseEffect;

Piece board[BOARD_SIZE][BOARD_SIZE];
bool validMoves[BOARD_SIZE][BOARD_SIZE];
int selR = -1, selC = -1;
PieceColor turn = WHITE_P;
MoveAnim anim = {0};
PulseEffect pulse = {0};
char statusText[64] = "WHITE TURN";
float glowPhase = 0.0f;

// دالة تنعيم الحركة (Cubic Ease-Out)
float EaseOutCubic(float t) {
    return 1.0f - powf(1.0f - t, 3.0f);
}

Vector2 GetTileCenter(int r, int c) {
    return (Vector2){
        BOARD_OFFSET_X + c * TILE_SIZE + TILE_SIZE / 2.0f,
        BOARD_OFFSET_Y + r * TILE_SIZE + TILE_SIZE / 2.0f
    };
}

void InitBoard(void) {
    for (int r = 0; r < BOARD_SIZE; r++) {
        for (int c = 0; c < BOARD_SIZE; c++) {
            board[r][c] = (Piece){ EMPTY, NONE, false };
            validMoves[r][c] = false;
        }
    }
    PieceType backRank[8] = { ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK };
    for (int c = 0; c < 8; c++) {
        board[0][c] = (Piece){ backRank[c], BLACK_P, false };
        board[1][c] = (Piece){ PAWN, BLACK_P, false };
        board[6][c] = (Piece){ PAWN, WHITE_P, false };
        board[7][c] = (Piece){ backRank[c], WHITE_P, false };
    }
    turn = WHITE_P;
    selR = -1; selC = -1;
    snprintf(statusText, sizeof(statusText), "WHITE TURN");
}

bool IsInside(int r, int c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
}

void ComputeValidMoves(int r, int c) {
    for (int i = 0; i < 8; i++)
        for (int j = 0; j < 8; j++)
            validMoves[i][j] = false;

    Piece p = board[r][c];
    if (p.type == EMPTY) return;

    int dir = (p.color == WHITE_P) ? -1 : 1;

    if (p.type == PAWN) {
        if (IsInside(r + dir, c) && board[r + dir][c].type == EMPTY) {
            validMoves[r + dir][c] = true;
            if (!p.moved && IsInside(r + 2 * dir, c) && board[r + 2 * dir][c].type == EMPTY)
                validMoves[r + 2 * dir][c] = true;
        }
        int dc[2] = { -1, 1 };
        for (int i = 0; i < 2; i++) {
            int nr = r + dir, nc = c + dc[i];
            if (IsInside(nr, nc) && board[nr][nc].type != EMPTY && board[nr][nc].color != p.color)
                validMoves[nr][nc] = true;
        }
    } else if (p.type == KNIGHT) {
        int dr[8] = { -2, -2, -1, -1, 1, 1, 2, 2 };
        int dc[8] = { -1, 1, -2, 2, -2, 2, -1, 1 };
        for (int i = 0; i < 8; i++) {
            int nr = r + dr[i], nc = c + dc[i];
            if (IsInside(nr, nc) && board[nr][nc].color != p.color)
                validMoves[nr][nc] = true;
        }
    } else if (p.type == KING) {
        for (int dr = -1; dr <= 1; dr++) {
            for (int dc = -1; dc <= 1; dc++) {
                if (dr == 0 && dc == 0) continue;
                int nr = r + dr, nc = c + dc;
                if (IsInside(nr, nc) && board[nr][nc].color != p.color)
                    validMoves[nr][nc] = true;
            }
        }
    } else {
        int dirs[8][2] = { {-1,0}, {1,0}, {0,-1}, {0,1}, {-1,-1}, {-1,1}, {1,-1}, {1,1} };
        int start = (p.type == BISHOP) ? 4 : 0;
        int end   = (p.type == ROOK)   ? 4 : 8;
        for (int d = start; d < end; d++) {
            int nr = r + dirs[d][0], nc = c + dirs[d][1];
            while (IsInside(nr, nc)) {
                if (board[nr][nc].type == EMPTY) {
                    validMoves[nr][nc] = true;
                } else {
                    if (board[nr][nc].color != p.color) validMoves[nr][nc] = true;
                    break;
                }
                nr += dirs[d][0];
                nc += dirs[d][1];
            }
        }
    }
}

// رسم قطع الشطرنج بأسلوب ZAKI (أبيض متوهج مقابل أسود بحواف بيضاء)
void DrawChessPiece(Piece p, Vector2 center, float scale) {
    if (p.type == EMPTY) return;
    bool isWhite = (p.color == WHITE_P);
    Color fill = isWhite ? WHITE : (Color){ 16, 16, 20, 255 };
    Color stroke = WHITE;
    float s = scale;

    // توهج ناعم خلف القطعة
    DrawCircleGradient((int)center.x, (int)center.y, 28 * s,
        isWhite ? (Color){255, 255, 255, 45} : (Color){255, 255, 255, 18}, BLANK);

    // القاعدة المشتركة لكل القطع
    DrawRectangleRounded((Rectangle){ center.x - 16*s, center.y + 14*s, 32*s, 6*s }, 0.8f, 8, fill);
    DrawRectangleRoundedLines((Rectangle){ center.x - 16*s, center.y + 14*s, 32*s, 6*s }, 0.8f, 8, stroke);

    switch (p.type) {
        case PAWN:
            DrawTriangle((Vector2){center.x, center.y - 8*s}, (Vector2){center.x - 11*s, center.y + 14*s}, (Vector2){center.x + 11*s, center.y + 14*s}, fill);
            DrawTriangleLines((Vector2){center.x, center.y - 8*s}, (Vector2){center.x - 11*s, center.y + 14*s}, (Vector2){center.x + 11*s, center.y + 14*s}, stroke);
            DrawCircleV((Vector2){center.x, center.y - 12*s}, 7*s, fill);
            DrawCircleLines((int)center.x, (int)(center.y - 12*s), 7*s, stroke);
            break;
        case ROOK:
            DrawRectangleRounded((Rectangle){ center.x - 11*s, center.y - 10*s, 22*s, 24*s }, 0.2f, 4, fill);
            DrawRectangleRoundedLines((Rectangle){ center.x - 11*s, center.y - 10*s, 22*s, 24*s }, 0.2f, 4, stroke);
            DrawRectangle((int)(center.x - 13*s), (int)(center.y - 17*s), (int)(26*s), (int)(7*s), fill);
            DrawRectangleLines((int)(center.x - 13*s), (int)(center.y - 17*s), (int)(26*s), (int)(7*s), stroke);
            break;
        case KNIGHT:
            DrawTriangle((Vector2){center.x - 4*s, center.y - 18*s}, (Vector2){center.x - 12*s, center.y + 14*s}, (Vector2){center.x + 12*s, center.y + 14*s}, fill);
            DrawTriangleLines((Vector2){center.x - 4*s, center.y - 18*s}, (Vector2){center.x - 12*s, center.y + 14*s}, (Vector2){center.x + 12*s, center.y + 14*s}, stroke);
            DrawCircleV((Vector2){center.x + 3*s, center.y - 10*s}, 8*s, fill);
            DrawCircleLines((int)(center.x + 3*s), (int)(center.y - 10*s), 8*s, stroke);
            break;
        case BISHOP:
            DrawEllipse((int)center.x, (int)(center.y + 1*s), 10*s, 14*s, fill);
            DrawEllipseLines((int)center.x, (int)(center.y + 1*s), 10*s, 14*s, stroke);
            DrawCircleV((Vector2){center.x, center.y - 16*s}, 4*s, fill);
            DrawCircleLines((int)center.x, (int)(center.y - 16*s), 4*s, stroke);
            break;
        case QUEEN:
            DrawTriangle((Vector2){center.x - 14*s, center.y - 12*s}, (Vector2){center.x - 9*s, center.y + 14*s}, (Vector2){center.x + 9*s, center.y + 14*s}, fill);
            DrawTriangle((Vector2){center.x + 14*s, center.y - 12*s}, (Vector2){center.x - 9*s, center.y + 14*s}, (Vector2){center.x + 9*s, center.y + 14*s}, fill);
            DrawTriangle((Vector2){center.x, center.y - 16*s}, (Vector2){center.x - 9*s, center.y + 14*s}, (Vector2){center.x + 9*s, center.y + 14*s}, fill);
            DrawCircleV((Vector2){center.x, center.y - 18*s}, 3.5f*s, stroke);
            DrawCircleV((Vector2){center.x - 14*s, center.y - 14*s}, 3*s, stroke);
            DrawCircleV((Vector2){center.x + 14*s, center.y - 14*s}, 3*s, stroke);
            break;
        case KING:
            DrawRectangleRounded((Rectangle){ center.x - 11*s, center.y - 8*s, 22*s, 22*s }, 0.3f, 6, fill);
            DrawRectangleRoundedLines((Rectangle){ center.x - 11*s, center.y - 8*s, 22*s, 22*s }, 0.3f, 6, stroke);
            DrawRectangle((int)(center.x - 2*s), (int)(center.y - 21*s), (int)(4*s), (int)(13*s), stroke);
            DrawRectangle((int)(center.x - 6*s), (int)(center.y - 17*s), (int)(12*s), (int)(4*s), stroke);
            break;
        default: break;
    }
}

void DrawGlowText(const char *text, int x, int y, int fontSize, Color color) {
    DrawText(text, x - 1, y, fontSize, (Color){255, 255, 255, 30});
    DrawText(text, x + 1, y, fontSize, (Color){255, 255, 255, 30});
    DrawText(text, x, y - 1, fontSize, (Color){255, 255, 255, 30});
    DrawText(text, x, y + 1, fontSize, (Color){255, 255, 255, 30});
    DrawText(text, x, y, fontSize, color);
}

int main(void) {
    SetConfigFlags(FLAG_MSAA_4X_HINT | FLAG_VSYNC_HINT);
    InitWindow(WIN_W, WIN_H, "ZAKI CHESS");
    SetTargetFPS(60);
    InitBoard();

    while (!WindowShouldClose()) {
        float dt = GetFrameTime();
        glowPhase += dt * 3.0f;

        // تحديث أنيميشن حركة القطعة
        if (anim.active) {
            anim.progress += dt * 4.2f; // سرعة انسيابية ~0.24 ثانية
            if (anim.progress >= 1.0f) {
                anim.progress = 1.0f;
                anim.active = false;
            }
        }

        // تحديث موجة التوهج عند النزول
        if (pulse.active) {
            pulse.radius += dt * 110.0f;
            pulse.alpha -= dt * 2.2f;
            if (pulse.alpha <= 0.0f) pulse.active = false;
        }

        // زر إعادة التشغيل (Reset Button)
        Rectangle resetBtn = { WIN_W / 2.0f - 95, 735, 190, 48 };
        Vector2 mouse = GetMousePosition();
        bool hoverReset = CheckCollisionPointRec(mouse, resetBtn);

        if (IsMouseButtonPressed(MOUSE_LEFT_BUTTON) && !anim.active) {
            if (hoverReset) {
                InitBoard();
            } else {
                int c = (int)((mouse.x - BOARD_OFFSET_X) / TILE_SIZE);
                int r = (int)((mouse.y - BOARD_OFFSET_Y) / TILE_SIZE);

                if (IsInside(r, c) && mouse.x >= BOARD_OFFSET_X && mouse.y >= BOARD_OFFSET_Y) {
                    if (selR != -1 && validMoves[r][c]) {
                        // تنفيذ النقلة مع الأنيميشن
                        Piece moving = board[selR][selC];
                        moving.moved = true;
                        bool capturedKing = (board[r][c].type == KING);

                        anim.active = true;
                        anim.piece = moving;
                        anim.startPos = GetTileCenter(selR, selC);
                        anim.endPos = GetTileCenter(r, c);
                        anim.progress = 0.0f;

                        pulse.active = true;
                        pulse.pos = anim.endPos;
                        pulse.radius = 10.0f;
                        pulse.alpha = 0.85f;

                        board[r][c] = moving;
                        board[selR][selC] = (Piece){ EMPTY, NONE, false };
                        selR = -1; selC = -1;

                        for (int i = 0; i < 8; i++)
                            for (int j = 0; j < 8; j++)
                                validMoves[i][j] = false;

                        if (capturedKing) {
                            snprintf(statusText, sizeof(statusText), "%s WINS!", (turn == WHITE_P) ? "WHITE" : "BLACK");
                        } else {
                            turn = (turn == WHITE_P) ? BLACK_P : WHITE_P;
                            snprintf(statusText, sizeof(statusText), "%s TURN", (turn == WHITE_P) ? "WHITE" : "BLACK");
                        }
                    } else if (board[r][c].color == turn) {
                        selR = r;
                        selC = c;
                        ComputeValidMoves(r, c);
                    } else {
                        selR = -1;
                        selC = -1;
                        for (int i = 0; i < 8; i++)
                            for (int j = 0; j < 8; j++)
                                validMoves[i][j] = false;
                    }
                }
            }
        }

        BeginDrawing();
        ClearBackground(ZAKI_BG);

        // الشعار العلوي ZAKI مع توهج
        DrawGlowText("ZAKI", 45, 32, 34, WHITE);

        // بطاقة الحالة العلوية (مثل بطاقات الواجهة)
        Rectangle statusCard = { WIN_W / 2.0f - 130, 26, 260, 48 };
        DrawRectangleRounded(statusCard, 0.5f, 16, ZAKI_CARD);
        DrawRectangleRoundedLines(statusCard, 0.5f, 16, ZAKI_BORDER);
        int textW = MeasureText(statusText, 20);
        DrawGlowText(statusText, (int)(WIN_W / 2.0f - textW / 2.0f), 40, 20, WHITE);

        // مؤشر الدور الدائري أعلى اليمين (مشابه لأيقونة Z)
        DrawCircleGradient(WIN_W - 65, 50, 28, ZAKI_GLOW, BLANK);
        DrawCircle(WIN_W - 65, 50, 20, (turn == WHITE_P) ? WHITE : ZAKI_CARD);
        DrawCircleLines(WIN_W - 65, 50, 20, WHITE);

        // الإطار الخارجي للرقعة بتصميم بطاقة ZAKI
        Rectangle boardFrame = { BOARD_OFFSET_X - 14, BOARD_OFFSET_Y - 14, BOARD_SIZE * TILE_SIZE + 28, BOARD_SIZE * TILE_SIZE + 28 };
        DrawRectangleRounded(boardFrame, 0.06f, 16, ZAKI_CARD);
        DrawRectangleRoundedLines(boardFrame, 0.06f, 16, ZAKI_BORDER);

        // رسم مربعات الرقعة
        for (int r = 0; r < BOARD_SIZE; r++) {
            for (int c = 0; c < BOARD_SIZE; c++) {
                Rectangle tile = { BOARD_OFFSET_X + c * TILE_SIZE, BOARD_OFFSET_Y + r * TILE_SIZE, TILE_SIZE, TILE_SIZE };
                Color tileCol = ((r + c) % 2 == 0) ? ZAKI_TILE_LITE : ZAKI_TILE_DARK;
                DrawRectangleRec(tile, tileCol);

                // توهج المربع المختار
                if (r == selR && c == selC) {
                    float alpha = 45 + sinf(glowPhase) * 20;
                    DrawRectangleRec(tile, (Color){ 255, 255, 255, (unsigned char)alpha });
                    DrawRectangleLinesEx(tile, 2.0f, WHITE);
                }

                // نقاط الحركة المتاحة المتوهجة
                if (validMoves[r][c]) {
                    Vector2 center = GetTileCenter(r, c);
                    float pulseR = 8.0f + sinf(glowPhase * 1.5f) * 2.0f;
                    DrawCircleGradient((int)center.x, (int)center.y, 20, (Color){255, 255, 255, 50}, BLANK);
                    if (board[r][c].type == EMPTY) {
                        DrawCircleV(center, pulseR, WHITE);
                    } else {
                        DrawCircleLines((int)center.x, (int)center.y, 26, WHITE);
                        DrawCircleLines((int)center.x, (int)center.y, 24, WHITE);
                    }
                }
            }
        }

        // موجة التوهج عند استقرار القطعة
        if (pulse.active) {
            DrawCircleLines((int)pulse.pos.x, (int)pulse.pos.y, pulse.radius, (Color){255, 255, 255, (unsigned char)(pulse.alpha * 255)});
        }

        // رسم القطع الثابتة
        for (int r = 0; r < BOARD_SIZE; r++) {
            for (int c = 0; c < BOARD_SIZE; c++) {
                if (board[r][c].type == EMPTY) continue;
                // تخطي القطعة التي تتحرك حالياً
                if (anim.active && fabs(GetTileCenter(r, c).x - anim.endPos.x) < 1.0f && fabs(GetTileCenter(r, c).y - anim.endPos.y) < 1.0f) {
                    continue;
                }
                float lift = (r == selR && c == selC) ? (1.12f + sinf(glowPhase) * 0.04f) : 1.0f;
                DrawChessPiece(board[r][c], GetTileCenter(r, c), lift);
            }
        }

        // رسم القطعة المتحركة بانسيابية مع تكبير خفيف أثناء الطيران
        if (anim.active) {
            float t = EaseOutCubic(anim.progress);
            Vector2 curPos = {
                anim.startPos.x + (anim.endPos.x - anim.startPos.x) * t,
                anim.startPos.y + (anim.endPos.y - anim.startPos.y) * t
            };
            float arcScale = 1.0f + sinf(anim.progress * PI) * 0.22f;
            DrawChessPiece(anim.piece, curPos, arcScale);
        }

        // زر إعادة اللعب السفلي بنفس تصميم زر Next الأبيض المتوهج
        DrawCircleGradient(WIN_W / 2, 759, hoverReset ? 115 : 95, ZAKI_GLOW, BLANK);
        DrawRectangleRounded(resetBtn, 0.8f, 16, hoverReset ? (Color){235, 235, 240, 255} : WHITE);
        int btnTextW = MeasureText("NEW GAME", 18);
        DrawText("NEW GAME", (int)(WIN_W / 2.0f - btnTextW / 2.0f), 750, 18, ZAKI_BG);

        EndDrawing();
    }

    CloseWindow();
    return 0;
}
